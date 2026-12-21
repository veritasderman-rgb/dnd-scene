/**
 * Okamžitá synchronizace mezi záložkami / okny téhož prohlížeče (BroadcastChannel).
 *
 * Režim „TV na kabelu“: ovladač i televize běží v jednom Chromu na jednom počítači, takže změny
 * nemusí čekat na server – ovladač je pošle kanálem hned a televize je ukáže za pár milisekund.
 * Server (polling) zůstává zdrojem pravdy: kanál jen zkracuje čekání. Kde BroadcastChannel není,
 * nic se nemění (vše jde jako dřív přes polling).
 *
 * Kanál je jeden na dobrodružství: `dnd-scena-<id>`.
 */
import type { Mapa, Stav, Udalost } from '../types';
import type { VykresTazeni } from '../mapa/tazeni';

export type ZmenaMapyKanal = Partial<Pick<Mapa, 'nazev' | 'mrizka' | 'mlha' | 'tokeny' | 'pohled' | 'steny' | 'dynamika' | 'doplnky'>>;

/** Událost s id vygenerovaným v prohlížeči (`kid`) – podle něj televize pozná, že ji už přehrála z kanálu. */
export type UdalostSKid = Udalost & { kid: string };

export type ZpravaKanalu =
  /** lokálně přijatá změna stavu (ještě před odpovědí serveru) */
  | { druh: 'stav'; od: string; seq: number; zmena: Partial<Stav> }
  /** server změnu `seq` uložil, dobrodružství má teď verzi `verze` */
  | { druh: 'stavOk'; od: string; seq: number; verze: number }
  /** server změnu odmítl – vrať se ke stavu ze serveru */
  | { druh: 'stavChyba'; od: string; seq: number }
  | { druh: 'udalost'; od: string; u: UdalostSKid }
  | { druh: 'mapa'; od: string; seq: number; mapaId: number; zmena: ZmenaMapyKanal }
  | { druh: 'mapaOk'; od: string; seq: number; mapaId: number; verze: number }
  | { druh: 'mapaChyba'; od: string; seq: number; mapaId: number }
  /** PJ táhne žeton (živá trasa pro TV); konec = puštěno (data = hotový přesun) nebo zrušeno (data = null) */
  | { druh: 'tazeni'; od: string; mapaId: number; data: VykresTazeni | null; konec?: boolean }
  /** něco se na serveru změnilo (nahraná scéna, preset…) – kdo poslouchá, ať se hned zeptá */
  | { druh: 'obnovit'; od: string };

type ZpravaBezOd = ZpravaKanalu extends infer Z ? (Z extends { od: string } ? Omit<Z, 'od'> : never) : never;

/** Identita této záložky (zprávy od sebe sama se ignorují). */
export const JA = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

let seqCitac = 0;
export function dalsiSeq() {
  return ++seqCitac;
}

export function noveKid() {
  try {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  } catch { // crypto.randomUUID není všude dostupné, stačí náhradní ID
    /* starší prohlížeč */
  }
  return `${JA}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const kanalDostupny = typeof BroadcastChannel !== 'undefined';

const kanaly = new Map<string, BroadcastChannel>();
const posluchaci = new Map<string, Set<(z: ZpravaKanalu) => void>>();

function kanal(id: string): BroadcastChannel | null {
  if (!kanalDostupny || !id) return null;
  let k = kanaly.get(id);
  if (!k) {
    try {
      k = new BroadcastChannel(`dnd-scena-${id}`);
    } catch { // bez BroadcastChannel stačí synchronizace přes server
      return null;
    }
    k.onmessage = (e: MessageEvent) => {
      const z = e.data as ZpravaKanalu;
      if (!z || typeof z !== 'object' || z.od === JA) return;
      for (const f of posluchaci.get(id) ?? []) {
        try {
          f(z);
        } catch (chyba) {
          console.warn('Zpráva kanálu selhala', chyba);
        }
      }
    };
    kanaly.set(id, k);
  }
  return k;
}

/** Pošle zprávu ostatním záložkám s tímto dobrodružstvím. Nikdy nevyhodí chybu. */
export function poslat(id: string | null | undefined, z: ZpravaBezOd) {
  if (!id) return;
  const k = kanal(id);
  if (!k) return;
  try {
    k.postMessage({ ...z, od: JA });
  } catch {
    /* např. data, která nejdou zkopírovat – polling to dožene */
  }
}

/** Poslouchá zprávy z ostatních záložek. Vrací funkci pro odhlášení. */
export function poslouchat(id: string, f: (z: ZpravaKanalu) => void): () => void {
  if (!kanal(id)) return () => undefined;
  let s = posluchaci.get(id);
  if (!s) {
    s = new Set();
    posluchaci.set(id, s);
  }
  s.add(f);
  return () => {
    s!.delete(f);
  };
}

/**
 * Id dobrodružství podle adresy stránky (/ovladac/:id, /mapa/:id/…, /tv/:id…).
 * Mapy se mění přes /api/mapa?id=MAPA bez id dobrodružství – kanál se proto vybere podle stránky.
 */
export function stulZAdresy(): string | null {
  if (typeof location === 'undefined') return null;
  const c = location.pathname.split('/').filter(Boolean);
  const stranky = ['ovladac', 'mapa', 'tv', 'knihovna', 'bestiar', 'generator', 'nastenka', 'boj'];
  return c.length >= 2 && stranky.includes(c[0]) ? c[1] : null;
}

/* ------------------------------------------------------------------ ochrana lokálních změn */

interface ZaznamOchrany {
  od: string;
  seq: number;
  /** verze serveru, od které server změnu obsahuje (null = ještě nepotvrzeno) */
  verze: number | null;
  cas: number;
}

/** Nepotvrzená změna se chrání nejdéle tak dlouho (odesílající záložka mohla spadnout). */
const MAX_NEPOTVRZENO = 8000;
/** Potvrzená změna se chrání, dokud polling nepřinese aspoň stejnou verzi – pojistka pro případ, že by nikdy nepřišla. */
const MAX_POTVRZENO = 10000;
/** Bez znalosti verze (odpověď serveru bez čísla) stačí krátké okno jako v ovladači. */
export const OCHRANA_MS = 1500;

/**
 * Chrání klíče změněné přes kanál, ať je o chvilku starší odpověď pollingu nevrátí zpět.
 * Změna se pustí, jakmile server vrátí verzi, která ji už obsahuje.
 */
export class OchranaKlicu {
  private z = new Map<string, ZaznamOchrany>();

  lokalni(klic: string, od: string, seq: number) {
    this.z.set(klic, { od, seq, verze: null, cas: Date.now() });
  }

  potvrdit(od: string, seq: number, verze: number) {
    const ted = Date.now();
    for (const r of this.z.values()) if (r.od === od && r.seq <= seq && r.verze == null) Object.assign(r, { verze, cas: ted });
  }

  /** Vrací klíče, které se tím uvolnily. */
  zamitnout(od: string, seq: number): string[] {
    const pryc: string[] = [];
    for (const [k, r] of this.z) if (r.od === od && r.seq <= seq) {
      this.z.delete(k);
      pryc.push(k);
    }
    return pryc;
  }

  /** Má se pro tento klíč ponechat lokální hodnota, když server poslal data ve verzi `verzeServeru`? */
  chraneny(klic: string, verzeServeru: number): boolean {
    const r = this.z.get(klic);
    if (!r) return false;
    const ubehlo = Date.now() - r.cas;
    if (r.verze == null) {
      if (ubehlo < MAX_NEPOTVRZENO) return true;
    } else if (verzeServeru < r.verze && ubehlo < MAX_POTVRZENO) return true;
    this.z.delete(klic);
    return false;
  }

  vse(): string[] {
    return [...this.z.keys()];
  }
}
