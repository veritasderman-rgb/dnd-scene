import { useState } from 'react';
import { inicialy } from '../mapa/tokeny';
import { TvurceZetonuOvladac } from './TvurceOvladac';
import type { Ctx } from './Komponenty';

/* Tvorba žetonu hráče je tenký obal nad společným tvůrcem (src/spolecne/TvurceZetonu.tsx). */

export interface VysledekZetonu {
  zeton: string;
  portret: string | null;
}

export default function ZetonPostavy({
  c,
  jmeno,
  postava,
  barva,
  zeton,
  portret,
  onHotovo,
  onZavrit,
}: {
  c: Ctx;
  jmeno: string;
  postava: string;
  barva: string;
  zeton: string | null;
  portret: string | null;
  onHotovo: (v: VysledekZetonu) => void;
  onZavrit: () => void;
}) {
  const nazev = postava.trim() || jmeno.trim() || 'Hráč';
  return (
    <TvurceZetonuOvladac
      c={c}
      nazev={nazev}
      barva={/^#[0-9a-f]{3,6}$/i.test(barva) ? barva : '#3b82f6'}
      kategorie="postava"
      vychoziObrazek={portret}
      ramecek="jednoduchy"
      ulozitPuvodni
      nadpis={`Žeton postavy: ${nazev}`}
      napoveda="Vyber obrázek postavy, posuň ho a přibliž do kruhu. Výsledný žeton dostane rám v barvě hráče."
      onZavrit={onZavrit}
      onHotovo={(url, puvodni) => {
        c.obnovit();
        onHotovo({ zeton: url, portret: puvodni });
      }}
    />
  );
}

/* ------------------------------------------------------------------ pole do formuláře hráče */

/** Kulatý náhled žetonu hráče (bez obrázku barevný kruh s iniciálou). */
export function ZetonNahled({ zeton, barva, nazev, velikost = 40 }: { zeton?: string | null; barva: string; nazev: string; velikost?: number }) {
  return zeton ? (
    <img className="hr-zeton-obr" src={zeton} alt="" draggable={false} style={{ width: velikost, height: velikost }} />
  ) : (
    <span className="hr-zeton-obr bez" aria-hidden="true" style={{ width: velikost, height: velikost, background: barva, fontSize: velikost * 0.42 }}>
      {inicialy(nazev).slice(0, 2)}
    </span>
  );
}

/** Pole „Žeton postavy“ s náhledem a tlačítkem, které otevře tvorbu žetonu. */
export function PoleZetonu({
  c,
  jmeno,
  postava,
  barva,
  zeton,
  portret,
  onZmena,
}: {
  c: Ctx;
  jmeno: string;
  postava: string;
  barva: string;
  zeton: string | null;
  portret: string | null;
  onZmena: (v: { zeton: string | null; portret: string | null }) => void;
}) {
  const [otevreno, setOtevreno] = useState(false);
  const nazev = postava.trim() || jmeno.trim() || 'Hráč';
  return (
    <div className="ov-pole hr-pole-zetonu">
      <span>Žeton postavy</span>
      <div className="hr-pole-zetonu-radek">
        <ZetonNahled zeton={zeton} barva={barva} nazev={nazev} velikost={56} />
        <div className="hr-pole-zetonu-tl">
          <button type="button" className="ov-tl" onClick={() => setOtevreno(true)}>
            {zeton ? 'Upravit žeton' : 'Vytvořit žeton'}
          </button>
          {zeton && (
            <button type="button" className="ov-tl nebezpecne" onClick={() => onZmena({ zeton: null, portret })}>
              Odebrat
            </button>
          )}
        </div>
      </div>
      {otevreno && (
        <ZetonPostavy
          c={c}
          jmeno={jmeno}
          postava={postava}
          barva={barva}
          zeton={zeton}
          portret={portret}
          onZavrit={() => setOtevreno(false)}
          onHotovo={(v) => {
            setOtevreno(false);
            onZmena({ zeton: v.zeton, portret: v.portret ?? portret });
          }}
        />
      )}
    </div>
  );
}
