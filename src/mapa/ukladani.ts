import type { Mapa } from '../types';
import { dalsiSeq, poslat as poslatKanalem, stulZAdresy } from '../hdmi/kanal';

export type KlicMapy = 'nazev' | 'mrizka' | 'mlha' | 'tokeny' | 'pohled' | 'steny' | 'dynamika' | 'doplnky';
export type ZmenaMapy = Partial<Pick<Mapa, KlicMapy>>;

/** Jak rychle se změna pošle: hned, nejvýš jednou za ms (throttle), nebo až po klidu ms (debounce). */
export type Planovani = { jak: 'hned' } | { jak: 'throttle'; ms: number } | { jak: 'debounce'; ms: number };

/** Jak často se rozpracovaná změna (tažení žetonu, kreslení mlhy) posílá ostatním záložkám (TV přes HDMI). */
const KANAL_MS = 33;

/** Doba po lokální změně, kdy se data ze serveru pro daný klíč ignorují (ať nepřeskočí zpět). */
const OCHRANA_MS = 1800;

/**
 * Ukládání změn mapy po klíčích. Na každý klíč běží nejvýš jeden požadavek; když mezitím přijde
 * další změna, pošle se po dokončení jen ta poslední. Pořadí zápisů jednoho klíče je tak zaručené.
 */
export class Ukladac {
  private cekajici = new Map<KlicMapy, unknown>();
  private bezi = new Set<KlicMapy>();
  private casovace = new Map<KlicMapy, ReturnType<typeof setTimeout>>();
  private posledniOdeslani = new Map<KlicMapy, number>();
  private posledniZmena = new Map<KlicMapy, number>();
  /** kanál: pořadové číslo poslední odvysílané hodnoty klíče, čas posledního vysílání a čekající vysílání */
  private seqKlice = new Map<KlicMapy, number>();
  private kanalCas = new Map<KlicMapy, number>();
  private kanalCeka = new Map<KlicMapy, ReturnType<typeof setTimeout>>();
  private stul = stulZAdresy();

  constructor(
    private mapaId: number,
    private odeslat: (mapaId: number, zmena: ZmenaMapy, seq?: number) => Promise<{ verze: number }>,
    private onVerze: (verze: number) => void,
    private onChyba: (e: unknown) => void,
  ) {}

  /** Odvysílá aktuální čekající hodnotu klíče do ostatních záložek (bez čekání na server). */
  private vysilat(klic: KlicMapy) {
    const t = this.kanalCeka.get(klic);
    if (t) clearTimeout(t);
    this.kanalCeka.delete(klic);
    if (!this.cekajici.has(klic)) return;
    const seq = dalsiSeq();
    this.seqKlice.set(klic, seq);
    this.kanalCas.set(klic, Date.now());
    poslatKanalem(this.stul, { druh: 'mapa', seq, mapaId: this.mapaId, zmena: { [klic]: this.cekajici.get(klic) } as ZmenaMapy });
  }

  private vysilatBrzy(klic: KlicMapy) {
    if (!this.stul) return;
    const ubehlo = Date.now() - (this.kanalCas.get(klic) ?? 0);
    if (ubehlo >= KANAL_MS) this.vysilat(klic);
    else if (!this.kanalCeka.has(klic)) this.kanalCeka.set(klic, setTimeout(() => this.vysilat(klic), KANAL_MS - ubehlo));
  }

  naplanovat<K extends KlicMapy>(klic: K, hodnota: Mapa[K], p: Planovani = { jak: 'hned' }) {
    this.cekajici.set(klic, hodnota);
    this.posledniZmena.set(klic, Date.now());
    this.vysilatBrzy(klic);
    const stary = this.casovace.get(klic);
    if (p.jak === 'hned') {
      if (stary) clearTimeout(stary);
      this.casovace.delete(klic);
      void this.poslat(klic);
    } else if (p.jak === 'debounce') {
      if (stary) clearTimeout(stary);
      this.casovace.set(
        klic,
        setTimeout(() => {
          this.casovace.delete(klic);
          void this.poslat(klic);
        }, p.ms),
      );
    } else {
      if (stary) return; // už naplánováno, pošle se nejnovější hodnota
      const ubehlo = Date.now() - (this.posledniOdeslani.get(klic) ?? 0);
      if (ubehlo >= p.ms) void this.poslat(klic);
      else
        this.casovace.set(
          klic,
          setTimeout(() => {
            this.casovace.delete(klic);
            void this.poslat(klic);
          }, p.ms - ubehlo),
        );
    }
  }

  private async poslat(klic: KlicMapy) {
    if (this.bezi.has(klic) || !this.cekajici.has(klic)) return;
    if (this.kanalCeka.has(klic)) this.vysilat(klic);
    const seq = this.seqKlice.get(klic);
    const hodnota = this.cekajici.get(klic);
    this.cekajici.delete(klic);
    this.bezi.add(klic);
    this.posledniOdeslani.set(klic, Date.now());
    try {
      const r = await this.odeslat(this.mapaId, { [klic]: hodnota } as ZmenaMapy, this.stul ? seq : undefined);
      this.onVerze(r.verze);
    } catch (e) {
      this.onChyba(e);
    } finally {
      this.bezi.delete(klic);
      this.posledniZmena.set(klic, Date.now());
      if (this.cekajici.has(klic) && !this.casovace.has(klic)) void this.poslat(klic);
    }
  }

  /** Má klíč neodeslanou / běžící / čerstvou změnu? Pak data ze serveru pro něj nepřebírej. */
  chraneny(klic: KlicMapy): boolean {
    if (this.cekajici.has(klic) || this.bezi.has(klic) || this.casovace.has(klic)) return true;
    return Date.now() - (this.posledniZmena.get(klic) ?? 0) < OCHRANA_MS;
  }

  zaneprazdneny(): boolean {
    return this.cekajici.size > 0 || this.bezi.size > 0 || this.casovace.size > 0;
  }

  /** Okamžitě odešli vše naplánované (při přepnutí mapy, zavření stránky). */
  dokoncit() {
    for (const [k, t] of this.casovace) {
      clearTimeout(t);
      this.casovace.delete(k);
    }
    for (const k of [...this.cekajici.keys()]) void this.poslat(k);
  }
}
