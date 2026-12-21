/** Obal nad YouTube IFrame API: playlist/video z libovolného vloženého odkazu, hlasitost, ztlumení (ducking), hlášení názvu skladby. */

interface YTVideoData {
  video_id: string;
  title: string;
}
interface YTPlayer {
  loadPlaylist(o: { list: string; listType: string; index?: number }): void;
  cuePlaylist(o: { list: string; listType: string; index?: number }): void;
  loadVideoById(id: string): void;
  cueVideoById(id: string): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  setVolume(v: number): void;
  setShuffle(b: boolean): void;
  setLoop(b: boolean): void;
  nextVideo(): void;
  previousVideo(): void;
  playVideoAt(i: number): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  getVideoData(): YTVideoData;
  getPlayerState(): number;
  getPlaylist(): string[] | null;
  destroy(): void;
  mute?(): void;
  isMuted?(): boolean;
  getIframe?(): HTMLIFrameElement;
}
export interface YTPlayerVerejny extends YTPlayer {}
interface YTNamespace {
  Player: new (
    el: HTMLElement,
    o: {
      width?: number | string;
      height?: number | string;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (e: { data: number }) => void;
        onError?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
}
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const STAV = { KONEC: 0, HRAJE: 1, PAUZA: 2, BUFFER: 3, ODLOZENO: 5 };

let apiSlib: Promise<void> | null = null;
/** Načte YouTube IFrame API (jednou pro celou stránku; sdílí ho hudba i videa na pozadí). */
export function nactiApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (!apiSlib) {
    apiSlib = new Promise<void>((resolve, reject) => {
      const predchozi = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try {
          predchozi?.();
        } finally {
          resolve();
        }
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => {
        apiSlib = null;
        reject(new Error('YouTube API se nepodařilo načíst'));
      };
      document.head.appendChild(s);
    });
  }
  return apiSlib;
}

export interface ZdrojYT {
  list?: string;
  video?: string;
}

const ID_RE = /^[\w-]{6,}$/;

/** Rozpozná playlist / video z URL nebo holého ID. */
export function parseZdroj(vstup: string): ZdrojYT | null {
  const s = (vstup || '').trim();
  if (!s) return null;
  if (/^[\w-]+$/.test(s)) {
    if (/^(PL|UU|OL|FL|LL|RD)[\w-]{10,}$/.test(s)) return { list: s };
    if (s.length === 11) return { video: s };
    if (s.length >= 12) return { list: s };
    return null;
  }
  let u: URL;
  try {
    u = new URL(/^[a-z]+:\/\//i.test(s) ? s : 'https://' + s);
  } catch { // neplatná adresa = není to odkaz na YouTube
    return null;
  }
  const list = u.searchParams.get('list');
  const v = u.searchParams.get('v');
  const cesta = u.pathname.split('/').filter(Boolean);
  let video: string | null = v;
  if (!video && u.hostname.includes('youtu.be')) video = cesta[0] ?? null;
  if (!video && ['shorts', 'embed', 'live', 'v'].includes(cesta[0] ?? '')) video = cesta[1] ?? null;
  // "Mix" playlisty (RD…) nejdou přes API načíst jako playlist – raději samotné video
  if (list && ID_RE.test(list) && !(list.startsWith('RD') && video)) return { list };
  if (video && ID_RE.test(video)) return { video };
  return null;
}

export interface HudbaStav {
  zdroj: string;
  prehravat: boolean;
  hlasitost: number;
  nahodne: boolean;
}

export class HudbaPrehravac {
  private player: YTPlayer | null = null;
  private pripraven = false;
  private stav: HudbaStav | null = null;
  private klic = '';
  private jePlaylist = false;
  private posledniPrehravat: boolean | null = null;
  private posledniNahodne: boolean | null = null;
  private shuffleCeka = false;
  private posledniVideoId = '';
  private chyby = 0;
  private duck = 1;
  private duckCil = 1;
  private rampa: ReturnType<typeof setInterval> | null = null;
  private rampaCas = 0;
  private zruseno = false;
  /** prolnutí při změně zdroje: násobitel hlasitosti 0–1 */
  private fade = 1;
  private fadeCasovac: ReturnType<typeof setInterval> | null = null;
  private fadeCeka = false;
  private vstupCeka = false;
  private vstupZaloha: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private host: HTMLElement,
    private onSkladba: (titulek: string) => void,
  ) {}

  async init(): Promise<void> {
    if (this.player) return;
    await nactiApi();
    if (this.zruseno || !window.YT) return;
    const mist = document.createElement('div');
    this.host.appendChild(mist);
    await new Promise<void>((resolve) => {
      this.player = new window.YT!.Player(mist, {
        width: 2,
        height: 2,
        playerVars: { autoplay: 1, controls: 0, disablekb: 1, playsinline: 1, rel: 0, origin: location.origin },
        events: {
          onReady: () => {
            this.pripraven = true;
            this.pouzit();
            resolve();
          },
          onStateChange: (e) => this.priZmeneStavu(e.data),
          onError: (e) => this.priChybe(e.data),
        },
      });
      // nečekej donekonečna
      setTimeout(resolve, 8000);
    });
  }

  nastav(s: HudbaStav) {
    this.stav = s;
    if (this.pripraven) this.pouzit();
  }

  private pouzit() {
    const p = this.player;
    const s = this.stav;
    if (!p || !s || !this.pripraven) return;
    try {
      const z = parseZdroj(s.zdroj);
      const klic = z ? (z.list ? 'l:' + z.list : 'v:' + z.video) : '';
      if (this.fadeCeka) {
        // stará skladba právě doznívá; DM mezitím zdroj změnil znovu, nebo hudbu zastavil (to je bez doznění)
        if (z && s.prehravat) {
          this.klic = klic;
          this.aplikujHlasitost();
          return;
        }
        this.zrusitFade();
        this.klic = '\u0000';
      }
      if (klic !== this.klic) {
        const hrala = this.klic !== '' && this.klic !== '\u0000' && this.jeAudioAktivni();
        if (z && s.prehravat && hrala) {
          // plynulý přechod: doznění staré skladby (~1,2 s), pak načtení nové a její nástup (~1,5 s)
          this.klic = klic;
          this.fadeCeka = true;
          this.rampaFade(0, 1200, () => {
            this.fadeCeka = false;
            this.nacistPoDoznemi();
          });
          return;
        }
        this.zrusitFade();
        this.nacistZdroj(klic, z, s);
      } else if (z && s.prehravat !== this.posledniPrehravat) {
        this.posledniPrehravat = s.prehravat;
        if (s.prehravat) p.playVideo();
        else p.pauseVideo();
      }
      if (this.jePlaylist && s.nahodne !== this.posledniNahodne && !this.shuffleCeka) {
        this.posledniNahodne = s.nahodne;
        p.setShuffle(s.nahodne);
      }
      this.aplikujHlasitost();
    } catch (e) {
      console.warn('Hudba: chyba při nastavení', e);
    }
  }

  /** Načte (nebo zastaví) zdroj podle aktuálního stavu. */
  private nacistZdroj(klic: string, z: ZdrojYT | null, s: HudbaStav) {
    const p = this.player;
    if (!p) return;
    this.klic = klic;
    this.posledniVideoId = '';
    this.chyby = 0;
    this.posledniPrehravat = s.prehravat;
    if (!z) {
      p.stopVideo();
      this.jePlaylist = false;
    } else if (z.list) {
      this.jePlaylist = true;
      this.shuffleCeka = true;
      const o = { list: z.list, listType: 'playlist' };
      if (s.prehravat) p.loadPlaylist(o);
      else p.cuePlaylist(o);
    } else if (z.video) {
      this.jePlaylist = false;
      this.shuffleCeka = false;
      if (s.prehravat) p.loadVideoById(z.video);
      else p.cueVideoById(z.video);
    }
  }

  private jeAudioAktivni(): boolean {
    try {
      const st = this.player?.getPlayerState();
      return st === STAV.HRAJE || st === STAV.BUFFER;
    } catch { // přehrávač YouTube může být ještě nepřipravený nebo už zrušený
      return false;
    }
  }

  /** Konec doznění staré skladby: načti nový zdroj (podle nejnovějšího stavu) a nech ho nastoupit zeslabením od nuly. */
  private nacistPoDoznemi() {
    const s = this.stav;
    if (!s || !this.player) return;
    const z = parseZdroj(s.zdroj);
    const klic = z ? (z.list ? 'l:' + z.list : 'v:' + z.video) : '';
    try {
      this.nacistZdroj(klic, z, s);
    } catch (e) {
      console.warn('Hudba: načtení po doznění selhalo', e);
    }
    if (z && s.prehravat) {
      this.fade = 0;
      this.vstupCeka = true;
      // záloha: kdyby se začátek přehrávání nepodařilo zachytit, nástup spustí časovač
      this.vstupZaloha = setTimeout(() => this.zacitNastup(), 5000);
    } else {
      this.fade = 1;
    }
    this.aplikujHlasitost();
  }

  private zacitNastup() {
    if (!this.vstupCeka) return;
    this.vstupCeka = false;
    if (this.vstupZaloha) clearTimeout(this.vstupZaloha);
    this.vstupZaloha = null;
    this.rampaFade(1, 1500);
  }

  /** Lineární změna násobitele hlasitosti (nezávislá na ztlumení při zvucích). */
  private rampaFade(cil: number, ms: number, hotovo?: () => void) {
    if (this.fadeCasovac) clearInterval(this.fadeCasovac);
    const od = this.fade;
    const t0 = performance.now();
    this.fadeCasovac = setInterval(() => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      this.fade = od + (cil - od) * k;
      this.aplikujHlasitost();
      if (k >= 1) {
        if (this.fadeCasovac) clearInterval(this.fadeCasovac);
        this.fadeCasovac = null;
        hotovo?.();
      }
    }, 40);
  }

  private zrusitFade() {
    if (this.fadeCasovac) clearInterval(this.fadeCasovac);
    this.fadeCasovac = null;
    if (this.vstupZaloha) clearTimeout(this.vstupZaloha);
    this.vstupZaloha = null;
    this.fadeCeka = false;
    this.vstupCeka = false;
    this.fade = 1;
  }

  private priZmeneStavu(stav: number) {
    const p = this.player;
    if (!p) return;
    try {
      if (stav === STAV.HRAJE || stav === STAV.ODLOZENO) {
        if (this.jePlaylist && this.shuffleCeka) {
          this.shuffleCeka = false;
          p.setLoop(true);
          const n = !!this.stav?.nahodne;
          this.posledniNahodne = n;
          p.setShuffle(n);
        }
        this.aplikujHlasitost();
      }
      if (stav === STAV.HRAJE) {
        this.chyby = 0;
        if (this.vstupCeka) this.zacitNastup();
        const d = p.getVideoData();
        if (d && d.video_id && d.video_id !== this.posledniVideoId) {
          this.posledniVideoId = d.video_id;
          this.hlasNazev(d.video_id, 0);
        }
      }
      if (stav === STAV.KONEC) {
        if (this.jePlaylist) p.playVideoAt(0);
        else {
          p.seekTo(0, true);
          p.playVideo();
        }
      }
    } catch (e) {
      console.warn('Hudba: chyba stavu', e);
    }
  }

  private hlasNazev(id: string, pokus: number) {
    const p = this.player;
    if (!p || this.zruseno || id !== this.posledniVideoId) return;
    try {
      const t = (p.getVideoData()?.title || '').trim();
      if (t) this.onSkladba(t);
      else if (pokus < 6) setTimeout(() => this.hlasNazev(id, pokus + 1), 450);
    } catch {
      /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
    }
  }

  private priChybe(kod: number) {
    const p = this.player;
    if (!p) return;
    // 100 nenalezeno/soukromé, 101/150 vložení zakázáno, 2/5 neplatné/nepřehratelné
    if ([100, 101, 150, 2, 5].includes(kod) && this.jePlaylist && this.chyby < 12) {
      this.chyby++;
      try {
        p.nextVideo();
      } catch {
        /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
      }
    }
  }

  prikaz(p: 'dalsi' | 'predchozi' | 'znovu') {
    const pl = this.player;
    if (!pl || !this.pripraven) return;
    try {
      if (p === 'dalsi') {
        if (this.jePlaylist) pl.nextVideo();
        else pl.seekTo(0, true);
      } else if (p === 'predchozi') {
        if (this.jePlaylist) pl.previousVideo();
        else pl.seekTo(0, true);
      } else {
        pl.seekTo(0, true);
      }
      if (this.stav?.prehravat) pl.playVideo();
    } catch (e) {
      console.warn('Hudba: příkaz selhal', e);
    }
  }

  /** Ztlumí hudbu na 30 % (rychle) nebo ji plynule vrátí (cca 1 s). */
  ztlumit(zapnout: boolean) {
    this.duckCil = zapnout ? 0.3 : 1;
    if (this.rampa) return;
    this.rampaCas = performance.now();
    this.rampa = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.2, (now - this.rampaCas) / 1000);
      this.rampaCas = now;
      if (this.duck > this.duckCil) this.duck = Math.max(this.duckCil, this.duck - dt * 5);
      else this.duck = Math.min(this.duckCil, this.duck + dt * 0.7);
      this.aplikujHlasitost();
      if (this.duck === this.duckCil && this.rampa) {
        clearInterval(this.rampa);
        this.rampa = null;
      }
    }, 50);
  }

  private aplikujHlasitost() {
    const p = this.player;
    if (!p || !this.pripraven || !this.stav) return;
    try {
      const h = Math.max(0, Math.min(100, this.stav.hlasitost));
      p.setVolume(Math.round(h * this.duck * this.fade));
    } catch {
      /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
    }
  }

  zrusit() {
    this.zruseno = true;
    this.zrusitFade();
    if (this.rampa) clearInterval(this.rampa);
    this.rampa = null;
    try {
      this.player?.destroy();
    } catch {
      /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
    }
    this.player = null;
    this.pripraven = false;
  }
}
