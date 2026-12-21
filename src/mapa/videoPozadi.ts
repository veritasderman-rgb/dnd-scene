/**
 * Ztlumené video z YouTube ve smyčce jako pozadí (animovaná mapa, animovaná scéna).
 * Je to samostatný přehrávač, nezávislý na hudebním přehrávači v src/tv/youtube.ts; nikdy se neodtlumí.
 */
import { nactiApi } from '../tv/youtube';
import type { YTPlayerVerejny } from '../tv/youtube';

/**
 * Iframe se zvětší o 12 % a ořízne, aby z okrajů zmizel titulek a logo YouTube.
 * Stejné přiblížení používá CSS (editor i TV) a náhled na plátně, takže souřadnice mapy sedí všude.
 */
export const PRIBLIZENI_YT = 1.12;

const HRAJE = 1;
const KONEC = 0;

export class VideoPozadi {
  private player: YTPlayerVerejny | null = null;
  private videoId: string | null = null;
  private nacteneId: string | null = null;
  private pripraven = false;
  private zruseno = false;
  private vytvari = false;
  private hraje = false;

  constructor(
    private host: HTMLElement,
    private onHraje?: (hraje: boolean) => void,
  ) {}

  nastav(videoId: string | null) {
    if (videoId === this.videoId) return;
    this.videoId = videoId;
    this.oznamit(false);
    if (!videoId) {
      try {
        this.player?.stopVideo();
      } catch {
        /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
      }
      this.nacteneId = null;
      return;
    }
    if (this.player && this.pripraven) this.nahrat();
    else void this.vytvorit();
  }

  private oznamit(h: boolean) {
    if (h === this.hraje) return;
    this.hraje = h;
    this.onHraje?.(h);
  }

  private async vytvorit() {
    if (this.vytvari || this.player || this.zruseno) return;
    this.vytvari = true;
    try {
      await nactiApi();
    } catch (e) {
      console.warn('YouTube API se nepodařilo načíst', e);
      this.vytvari = false;
      return;
    }
    if (this.zruseno || !window.YT) return;
    const id = this.videoId;
    if (!id) {
      this.vytvari = false;
      return;
    }
    const misto = document.createElement('div');
    this.host.appendChild(misto);
    this.nacteneId = id;
    this.player = new window.YT.Player(misto, {
      width: '100%',
      height: '100%',
      videoId: id,
      playerVars: {
        autoplay: 1,
        mute: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        modestbranding: 1,
        rel: 0,
        iv_load_policy: 3,
        playsinline: 1,
        loop: 1,
        playlist: id,
        cc_load_policy: 0,
        origin: location.origin,
      },
      events: {
        onReady: () => {
          this.pripraven = true;
          this.vytvari = false;
          this.ztlumit();
          if (this.videoId !== this.nacteneId) this.nahrat();
          else {
            try {
              this.player?.playVideo();
            } catch {
              /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
            }
          }
        },
        onStateChange: (e) => {
          if (e.data === HRAJE) {
            this.ztlumit();
            this.oznamit(true);
          } else if (e.data === KONEC) {
            try {
              this.player?.seekTo(0, true);
              this.player?.playVideo();
            } catch {
              /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
            }
          }
        },
        onError: () => this.oznamit(false),
      },
    }) as YTPlayerVerejny;
    try {
      const iframe = this.player.getIframe?.();
      if (iframe) {
        iframe.setAttribute('tabindex', '-1');
        iframe.setAttribute('aria-hidden', 'true');
      }
    } catch {
      /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
    }
  }

  private nahrat() {
    const p = this.player;
    const id = this.videoId;
    if (!p || !id || id === this.nacteneId) return;
    this.nacteneId = id;
    try {
      this.ztlumit();
      // smyčka se řeší přes stav KONEC (playlist z jednoho videa po loadVideoById neplatí)
      p.loadVideoById(id);
    } catch {
      /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
    }
  }

  private ztlumit() {
    try {
      this.player?.mute?.();
      this.player?.setVolume(0);
    } catch {
      /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
    }
  }

  zrusit() {
    this.zruseno = true;
    try {
      this.player?.destroy();
    } catch {
      /* přehrávač YouTube může být ještě nepřipravený nebo už zrušený */
    }
    this.player = null;
    this.host.replaceChildren();
  }
}
