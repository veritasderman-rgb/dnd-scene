import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

/** Hvězdička „oblíbené“. */
export function Hvezda({ aktivni, onKlik, velka }: { aktivni: boolean; onKlik: () => void; velka?: boolean }) {
  return (
    <button
      type="button"
      className={`kn-hvezda ${aktivni ? 'aktivni' : ''} ${velka ? 'velka' : ''}`}
      aria-pressed={aktivni}
      aria-label={aktivni ? 'Odebrat z oblíbených' : 'Přidat do oblíbených'}
      title={aktivni ? 'Odebrat z oblíbených' : 'Přidat do oblíbených'}
      onClick={(e) => {
        e.stopPropagation();
        onKlik();
      }}
    >
      {aktivni ? '★' : '☆'}
    </button>
  );
}

export function Kostry({ pocet = 8, zeton, seznam }: { pocet?: number; zeton?: boolean; seznam?: boolean }) {
  if (seznam) {
    return (
      <div className="kv-kostry" aria-hidden="true">
        {Array.from({ length: pocet }, (_, i) => (
          <div key={i} className="kv-kostra kn-kostra-blok" />
        ))}
      </div>
    );
  }
  return (
    <div className={`kn-mrizka ${zeton ? 'zetony' : ''}`} aria-busy="true" aria-label="Načítám">
      {Array.from({ length: pocet }, (_, i) => (
        <div key={i} className={`kn-karta kn-kostra ${zeton ? 'zeton' : ''}`} aria-hidden="true">
          <div className="kn-kostra-obr kn-kostra-blok" />
          <div className="kn-telo">
            <div className="kn-kostra-radek kn-kostra-blok" />
            <div className="kn-kostra-radek kratky kn-kostra-blok" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Chipy se štítky: prvních `kolik` je vidět, zbytek za „Další“. Vybraný štítek je vždy vidět. */
export function Chipy({
  polozky,
  vybrany,
  onVyber,
  kolik = 12,
  popisek,
  celkemVse,
  seznam,
}: {
  polozky: { nazev: string; pocet: number }[];
  vybrany: string | null;
  onVyber: (nazev: string | null) => void;
  kolik?: number;
  popisek: string;
  celkemVse?: number;
  /** na úzkém panelu: jeden vodorovně posuvný řádek */
  seznam?: boolean;
}) {
  const [vse, setVse] = useState(false);
  const viditelne = vse ? polozky : polozky.slice(0, kolik);
  const vyber = vybrany && !viditelne.some((p) => p.nazev === vybrany) ? polozky.find((p) => p.nazev === vybrany) : null;
  const zobraz = vyber ? [vyber, ...viditelne] : viditelne;
  if (polozky.length === 0 && !vybrany) return null;
  return (
    <div className={`kn-stitky ${seznam ? 'rada' : ''}`} role="group" aria-label={popisek}>
      <button type="button" className={`kn-stitek ${!vybrany ? 'zrusit' : ''}`} onClick={() => onVyber(null)}>
        Vše{celkemVse != null && !vybrany ? <small>{celkemVse}</small> : null}
      </button>
      {zobraz.map((p) => (
        <button key={p.nazev} type="button" className={`kn-stitek ${vybrany === p.nazev ? 'zrusit' : ''}`} aria-pressed={vybrany === p.nazev} onClick={() => onVyber(vybrany === p.nazev ? null : p.nazev)}>
          {p.nazev} <small>{p.pocet}</small>
        </button>
      ))}
      {polozky.length > kolik && (
        <button type="button" className="kn-stitek dalsi" onClick={() => setVse((v) => !v)}>
          {vse ? 'Méně' : `Další (${polozky.length - kolik})`}
        </button>
      )}
    </div>
  );
}

/** Konec seznamu: automaticky donačte další stránku při doscrollování, tlačítko je pro jistotu vždy po ruce. */
export function Dolni({ zobrazeno, celkem, nacita, onDalsi }: { zobrazeno: number; celkem: number; nacita: boolean; onDalsi: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const dalsi = useRef(onDalsi);
  dalsi.current = onDalsi;
  const jeVic = zobrazeno < celkem;
  useEffect(() => {
    const el = ref.current;
    if (!el || !jeVic || typeof IntersectionObserver === 'undefined') return;
    const o = new IntersectionObserver((z) => z.some((x) => x.isIntersecting) && dalsi.current(), { rootMargin: '600px 0px' });
    o.observe(el);
    return () => o.disconnect();
  }, [jeVic, zobrazeno]);
  if (celkem === 0) return null;
  return (
    <div className="kn-dolni" ref={ref}>
      <p className="kn-pocet" aria-live="polite">
        Zobrazeno {zobrazeno} z {celkem}
      </p>
      {jeVic && (
        <button type="button" className="ov-tl" disabled={nacita} onClick={onDalsi}>
          {nacita ? 'Načítám…' : 'Načíst další'}
        </button>
      )}
    </div>
  );
}

export function Prazdno({ nadpis, text, children }: { nadpis: string; text: string; children?: ReactNode }) {
  return (
    <div className="kn-prazdno">
      <p className="kn-prazdno-nadpis">{nadpis}</p>
      <p>{text}</p>
      {children}
    </div>
  );
}
