import type { VrstvaAmbience } from '../types';
import { nactiApi, parseZdroj } from './youtube';
import type { YTPlayerVerejny } from './youtube';

/**
 * Vrstvy ambience: každá zapnutá vrstva má vlastní skrytý YouTube přehrávač (nezávislý na hudbě
 * i na animované scéně), hraje ve smyčce a má vlastní hlasitost. Vrstvy se identifikují podle zdroje,
 * takže změna jedné vrstvy (hlasitost, přidání, odebrání) ostatní nerestartuje.
 */

const GLOBALNI_FAKTOR = 0.9;
const STAV = { KONEC: 0, HRAJE: 1, ODLOZENO: 5 };

interface Bezi {
  klic: string;
  host: HTMLElement;
  player: YTPlayerVerejny | null;
  pripraven: boolean;
  jePlaylist: boolean;
  hlasitost: number;
  chyb: number;
  zruseno: boolean;
}

export class AmbiencePrehravac {
  private vrstvy = new Map<string, Bezi>();
  private duck = 1;
  private duckCil = 1;
  private rampa: ReturnType<typeof setInterval> | null = null;
  private rampaCas = 0;
  private zruseno = false;
  private nahlaseno = new Set<string>();

  constructor(private host: HTMLElement) {}

  /** Sesynchronizuje běžící přehrávače s požadovaným seznamem (max. 3 vrstvy). */
  nastav(vrstvy: VrstvaAmbience[]) {
    if (this.zruseno) return;
    const chtene = new Map<string, { zdroj: string; hlasitost: number }>();
    const pocty = new Map<string, number>();
    for (const v of vrstvy.slice(0, 3)) {
      if (!v || !v.zapnuta) continue;
      const z = parseZdroj(v.zdroj);
      if (!z) continue;
      const zaklad = z.list ? 'l:' + z.list : 'v:' + z.video;
      const n = pocty.get(zaklad) ?? 0;
      pocty.set(zaklad, n + 1);
      chtene.set(n === 0 ? zaklad : `${zaklad}#${n}`, { zdroj: v.zdroj, hlasitost: v.hlasitost });
    }
    for (const [klic, b] of this.vrstvy) {
      if (!chtene.has(klic)) {
        this.odstranit(b);
        this.vrstvy.delete(klic);
      }
    }
    for (const [klic, c] of chtene) {
      const h = Math.max(0, Math.min(100, Number.isFinite(c.hlasitost) ? c.hlasitost : 0));
      const b = this.vrstvy.get(klic);
      if (b) {
        b.hlasitost = h;
        this.aplikuj(b);
      } else {
        this.vytvorit(klic, c.zdroj, h);
      }
    }
  }

  private vytvorit(klic: string, zdroj: string, hlasitost: number) {
    const z = parseZdroj(zdroj);
    if (!z) return;
    const mist = document.createElement('div');
    const obal = document.createElement('div');
    obal.appendChild(mist);
    this.host.appendChild(obal);
    const b: Bezi = { klic, host: obal, player: null, pripraven: false, jePlaylist: Boolean(z.list), hlasitost, chyb: 0, zruseno: false };
    this.vrstvy.set(klic, b);
    nactiApi()
      .then(() => {
        if (b.zruseno || this.zruseno || !window.YT) return;
        b.player = new window.YT.Player(mist, {
          width: 2,
          height: 2,
          playerVars: { autoplay: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: location.origin },
          events: {
            onReady: () => {
              if (b.zruseno) return;
              b.pripraven = true;
              try {
                if (z.list) b.player!.loadPlaylist({ list: z.list, listType: 'playlist' });
                else if (z.video) b.player!.loadVideoById(z.video);
                this.aplikuj(b);
              } catch (e) {
                this.nahlasit(b, e);
              }
            },
            onStateChange: (e) => this.priStavu(b, e.data),
            onError: (e) => this.priChybe(b, e.data),
          },
        });
      })
      .catch((e) => this.nahlasit(b, e));
  }

  private priStavu(b: Bezi, stav: number) {
    const p = b.player;
    if (!p || b.zruseno) return;
    try {
      if (stav === STAV.HRAJE || stav === STAV.ODLOZENO) {
        if (b.jePlaylist) p.setLoop(true);
        b.chyb = 0;
        this.aplikuj(b);
      }
      if (stav === STAV.KONEC) {
        if (b.jePlaylist) p.playVideoAt(0);
        else {
          p.seekTo(0, true);
          p.playVideo();
        }
      }
    } catch (e) {
      this.nahlasit(b, e);
    }
  }

  private priChybe(b: Bezi, kod: number) {
    const p = b.player;
    if (!p || b.zruseno) return;
    if (b.jePlaylist && b.chyb < 8) {
      b.chyb++;
      try {
        p.nextVideo();
        return;
      } catch {
        /* spadne do hlášení */
      }
    }
    this.nahlasit(b, new Error(`chyba přehrávače ${kod}`));
  }

  private nahlasit(b: Bezi, e: unknown) {
    if (this.nahlaseno.has(b.klic)) return;
    this.nahlaseno.add(b.klic);
    console.warn(`Ambience (${b.klic}) nejde přehrát`, e);
  }

  private aplikuj(b: Bezi) {
    if (!b.player || !b.pripraven) return;
    try {
      b.player.setVolume(Math.round(b.hlasitost * GLOBALNI_FAKTOR * this.duck));
    } catch {
      /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
    }
  }

  /** Při efektech ztlumí ambience na 60 %, pak plynule vrátí. */
  ztlumit(zapnout: boolean) {
    this.duckCil = zapnout ? 0.6 : 1;
    if (this.rampa) return;
    this.rampaCas = performance.now();
    this.rampa = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.2, (now - this.rampaCas) / 1000);
      this.rampaCas = now;
      if (this.duck > this.duckCil) this.duck = Math.max(this.duckCil, this.duck - dt * 4);
      else this.duck = Math.min(this.duckCil, this.duck + dt * 0.6);
      for (const b of this.vrstvy.values()) this.aplikuj(b);
      if (this.duck === this.duckCil && this.rampa) {
        clearInterval(this.rampa);
        this.rampa = null;
      }
    }, 50);
  }

  private odstranit(b: Bezi) {
    b.zruseno = true;
    try {
      b.player?.destroy();
    } catch {
      /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
    }
    b.player = null;
    b.host.remove();
  }

  zrusit() {
    this.zruseno = true;
    if (this.rampa) clearInterval(this.rampa);
    this.rampa = null;
    for (const b of this.vrstvy.values()) this.odstranit(b);
    this.vrstvy.clear();
  }
}
