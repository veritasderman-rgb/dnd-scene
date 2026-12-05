import { useRef, useState } from 'react';
import type { KategorieZetonu, MapaPrehled, Nepritel, SadaNepratel, Zeton } from '../types';
import { crText } from '../bestiar';
import { Ikona } from './Ikony';
import { MIME_ZETON } from './PlatnoEditoru';
import { BARVY_KATEGORII, KATEGORIE, NAZVY_KATEGORII, NAZVY_KATEGORII_JEDN, inicialy } from './tokeny';
import { pocetVSade, popisSady } from './Sady';

interface Props {
  mapy: MapaPrehled[];
  mapaId: number | null;
  naTvId: number | null;
  zetony: Zeton[];
  nahravam: string | null;
  onVybratMapu: (id: number) => void;
  onNahratMapu: (f: File) => void;
  onMapaYoutube: () => void;
  onMapaOdkaz: () => void;
  onMapaKnihovna: () => void;
  onPrejmenovatMapu: (m: MapaPrehled) => void;
  onDuplikovatMapu: (m: MapaPrehled) => void;
  onSmazatMapu: (m: MapaPrehled) => void;
  onNahratZeton: (f: File, k: KategorieZetonu) => void;
  onZetonOdkaz: (k: KategorieZetonu) => void;
  onZetonKnihovna: () => void;
  onRychlyZeton: () => void;
  onSmazatZeton: (z: Zeton) => void;
  onPolozit: (z: Zeton) => void;
  /* nepřátelé dobrodružství */
  nepratele: Nepritel[];
  nahodneHp: boolean;
  onNahodneHp: (v: boolean) => void;
  onPolozitNepritele: (n: Nepritel) => void;
  odkazBestiar: string;
  /* sady nepřátel (nepovinné – bez nich se sekce neukáže) */
  sady?: SadaNepratel[];
  onNovaSada?: () => void;
  onUpravitSadu?: (s: SadaNepratel) => void;
  onSmazatSadu?: (s: SadaNepratel) => void;
  onPolozitSadu?: (s: SadaNepratel) => void;
}

export default function LevyPanel(p: Props) {
  const souborMapy = useRef<HTMLInputElement>(null);
  const souborZetonu = useRef<HTMLInputElement>(null);
  const [kategorie, setKategorie] = useState<KategorieZetonu>('nepritel');
  const [hledat, setHledat] = useState('');
  const q = hledat.trim().toLowerCase();
  const zetony = q ? p.zetony.filter((z) => z.nazev.toLowerCase().includes(q)) : p.zetony;
  const nepratele = q ? p.nepratele.filter((n) => n.nazev.toLowerCase().includes(q)) : p.nepratele;

  return (
    <aside className="me-levy">
      <section className="me-sekce me-sekce-mapy">
        <div className="me-sekce-hlava">
          <h2>
            <Ikona jmeno="mapa" velikost={15} /> Mapy
          </h2>
          <span className="me-pocet">{p.mapy.length}</span>
        </div>
        <div className="me-pridat-radek">
          <button type="button" className="me-tl male zlate" onClick={() => souborMapy.current?.click()} title="Nahrát obrázek mapy z počítače">
            <Ikona jmeno="nahrat" velikost={15} /> Nahrát
          </button>
          <button type="button" className="me-tl male" onClick={p.onMapaYoutube} title="Animovaná mapa z YouTube">
            <Ikona jmeno="youtube" velikost={15} />
          </button>
          <button type="button" className="me-tl male" onClick={p.onMapaOdkaz} title="Mapa z odkazu na obrázek">
            <Ikona jmeno="odkaz" velikost={15} />
          </button>
          <button type="button" className="me-tl male" onClick={p.onMapaKnihovna} title="Mapa z knihovny">
            <Ikona jmeno="kniha" velikost={15} /> Knihovna
          </button>
          <input
            ref={souborMapy}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) p.onNahratMapu(f);
            }}
          />
        </div>
        {p.nahravam && <div className="me-nahravam">{p.nahravam}</div>}
        <div className="me-seznam-map">
          {!p.mapy.length && <p className="me-prazdno">Zatím žádná mapa. Nahraj obrázek nebo si vyber z knihovny.</p>}
          {p.mapy.map((m) => (
            <div
              key={m.id}
              className={`me-mapa-polozka ${m.id === p.mapaId ? 'aktivni' : ''}`}
              onClick={() => p.onVybratMapu(m.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === 'Enter' && p.onVybratMapu(m.id)}
            >
              <div className="me-mapa-nahled">
                <img src={m.podklad.url} alt="" loading="lazy" draggable={false} />
                {m.podklad.typ === 'youtube' && <span className="me-mapa-yt">▶</span>}
              </div>
              <div className="me-mapa-text">
                <b title={m.nazev}>{m.nazev}</b>
                <small>
                  {m.id === p.naTvId ? <span className="me-ziva">● na TV</span> : m.podklad.typ === 'youtube' ? 'animovaná' : `${m.podklad.sirka} × ${m.podklad.vyska}`}
                </small>
              </div>
              <div className="me-mapa-akce" onClick={(e) => e.stopPropagation()}>
                <button type="button" title="Přejmenovat" onClick={() => p.onPrejmenovatMapu(m)}>
                  <Ikona jmeno="tuzka" velikost={14} />
                </button>
                <button type="button" title="Duplikovat" onClick={() => p.onDuplikovatMapu(m)}>
                  <Ikona jmeno="kopie" velikost={14} />
                </button>
                <button type="button" title="Smazat" className="nebezpecne" onClick={() => p.onSmazatMapu(m)}>
                  <Ikona jmeno="kos" velikost={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="me-sekce me-sekce-zetony">
        <div className="me-sekce-hlava">
          <h2>
            <Ikona jmeno="zeton" velikost={15} /> Žetony
          </h2>
          <span className="me-pocet">{p.zetony.length}</span>
        </div>
        <div className="me-pridat-radek">
          <button type="button" className="me-tl male zlate" onClick={() => souborZetonu.current?.click()} title={`Nahrát obrázek žetonu (kategorie: ${NAZVY_KATEGORII_JEDN[kategorie]})`}>
            <Ikona jmeno="nahrat" velikost={15} /> Nahrát
          </button>
          <button type="button" className="me-tl male" onClick={() => p.onZetonOdkaz(kategorie)} title="Žeton z odkazu na obrázek">
            <Ikona jmeno="odkaz" velikost={15} />
          </button>
          <button type="button" className="me-tl male" onClick={p.onZetonKnihovna} title="Žetony z knihovny">
            <Ikona jmeno="kniha" velikost={15} />
          </button>
          <button type="button" className="me-tl male" onClick={p.onRychlyZeton} title="Rychlý žeton bez obrázku (jméno + barva)">
            <Ikona jmeno="plus" velikost={15} /> Rychlý
          </button>
          <input
            ref={souborZetonu}
            type="file"
            accept="image/png,image/webp,image/jpeg,image/svg+xml,image/gif"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) p.onNahratZeton(f, kategorie);
            }}
          />
        </div>
        <div className="me-kategorie-volba" title="Kategorie pro nově nahrané žetony">
          {KATEGORIE.map((k) => (
            <button key={k} type="button" className={kategorie === k ? 'aktivni' : ''} onClick={() => setKategorie(k)}>
              <i style={{ background: BARVY_KATEGORII[k] }} />
              {NAZVY_KATEGORII_JEDN[k]}
            </button>
          ))}
        </div>
        {p.zetony.length + p.nepratele.length > 8 && (
          <label className="me-kn-hledat male">
            <Ikona jmeno="hledat" velikost={14} />
            <input value={hledat} onChange={(e) => setHledat(e.target.value)} placeholder="Hledat žeton…" />
          </label>
        )}
        <div className="me-paleta">
          <div className="me-paleta-skupina me-nepratele-skupina">
            <h3>
              <i style={{ background: BARVY_KATEGORII.nepritel }} />
              Nepřátelé dobrodružství
              <a className="me-odkaz-bestiar" href={p.odkazBestiar} title="Otevřít bestiář – přidat nepřátele ze SRD nebo vlastní">
                <Ikona jmeno="bestiar" velikost={13} /> Bestiář
              </a>
            </h3>
            {p.nepratele.length > 0 && (
              <label className="me-nahodne-hp" title="Při položení hodit životy podle vzorce (např. 3d6) místo průměru">
                <input type="checkbox" checked={p.nahodneHp} onChange={(e) => p.onNahodneHp(e.target.checked)} /> náhodné HP
              </label>
            )}
            {!p.nepratele.length ? (
              <p className="me-prazdno">
                Zatím žádní. V <a href={p.odkazBestiar}>bestiáři</a> přidej nestvůry ze SRD, jejich slabší či silnější varianty, nebo vlastní nepřátele.
              </p>
            ) : (
              <div className="me-paleta-mrizka">
                {nepratele.map((n) => (
                  <div
                    key={n.id}
                    className="me-paleta-zeton"
                    draggable
                    title={`${n.nazev} · CR ${crText(n.staty.cr)} · HP ${n.staty.hp} · OČ ${n.staty.ac} – přetáhni na mapu, nebo klikni`}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(MIME_ZETON, JSON.stringify({ nepritel: n.id }));
                      e.dataTransfer.effectAllowed = 'copy';
                      const img = e.currentTarget.querySelector('.me-paleta-obr');
                      if (img) e.dataTransfer.setDragImage(img, 22, 22);
                    }}
                    onClick={() => p.onPolozitNepritele(n)}
                  >
                    <span className="me-paleta-obr" style={{ borderColor: BARVY_KATEGORII[n.kategorie] }}>
                      {n.obrazek ? <img src={n.obrazek} alt="" draggable={false} loading="lazy" /> : <b className="me-paleta-inicialy" style={{ background: BARVY_KATEGORII[n.kategorie] }}>{inicialy(n.nazev)}</b>}
                    </span>
                    <span className="me-paleta-nazev">{n.nazev}</span>
                    <span className="me-paleta-cr">CR {crText(n.staty.cr)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          {p.sady && (
            <div className="me-paleta-skupina me-sady-skupina">
              <h3>
                <Ikona jmeno="skupina" velikost={13} />
                Sady nepřátel
                <button type="button" className="me-odkaz-bestiar" onClick={p.onNovaSada} disabled={!p.nepratele.length} title={p.nepratele.length ? 'Poskládat novou sadu z nepřátel dobrodružství' : 'Nejdřív přidej nepřátele v bestiáři'}>
                  <Ikona jmeno="plus" velikost={12} /> Nová
                </button>
              </h3>
              {!p.sady.length ? (
                <p className="me-prazdno">{p.nepratele.length ? 'Poskládej sadu (např. 4 goblini + šéf) a přetáhni ji na mapu najednou.' : 'Sady se skládají z nepřátel dobrodružství.'}</p>
              ) : (
                <div className="me-sady">
                  {p.sady.map((s) => (
                    <div
                      key={s.id}
                      className="me-sada"
                      draggable
                      title="Přetáhni na mapu (nebo klikni) – nepřátelé se rozestaví kolem místa puštění"
                      onDragStart={(e) => {
                        e.dataTransfer.setData(MIME_ZETON, JSON.stringify({ sada: s.id }));
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => p.onPolozitSadu?.(s)}
                    >
                      <span className="me-sada-odznak">{pocetVSade(s)}</span>
                      <span className="me-sada-text">
                        <b>{s.nazev}</b>
                        <small>{popisSady(s, p.nepratele) || 'prázdná sada'}</small>
                      </span>
                      <span className="me-sada-akce" onClick={(e) => e.stopPropagation()}>
                        <button type="button" title="Upravit sadu" onClick={() => p.onUpravitSadu?.(s)}>
                          <Ikona jmeno="tuzka" velikost={13} />
                        </button>
                        <button type="button" title="Smazat sadu" className="nebezpecne" onClick={() => p.onSmazatSadu?.(s)}>
                          <Ikona jmeno="kos" velikost={13} />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          {!p.zetony.length && <p className="me-prazdno">Paleta je prázdná. Nahraj obrázek, přidej z knihovny, nebo vytvoř rychlý žeton.</p>}
          {KATEGORIE.map((k) => {
            const vk = zetony.filter((z) => z.kategorie === k);
            if (!vk.length) return null;
            return (
              <div key={k} className="me-paleta-skupina">
                <h3>
                  <i style={{ background: BARVY_KATEGORII[k] }} />
                  {NAZVY_KATEGORII[k]}
                </h3>
                <div className="me-paleta-mrizka">
                  {vk.map((z) => (
                    <div
                      key={z.id}
                      className="me-paleta-zeton"
                      draggable
                      title={`${z.nazev} – přetáhni na mapu, nebo klikni`}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(MIME_ZETON, JSON.stringify({ zeton: z.id }));
                        e.dataTransfer.effectAllowed = 'copy';
                        const img = e.currentTarget.querySelector('img');
                        if (img) e.dataTransfer.setDragImage(img, 22, 22);
                      }}
                      onClick={() => p.onPolozit(z)}
                    >
                      <span className="me-paleta-obr" style={{ borderColor: BARVY_KATEGORII[z.kategorie] }}>
                        <img src={z.url} alt="" draggable={false} loading="lazy" />
                      </span>
                      <span className="me-paleta-nazev">{z.nazev}</span>
                      <button
                        type="button"
                        className="me-paleta-smazat"
                        title="Odebrat z palety"
                        onClick={(e) => {
                          e.stopPropagation();
                          p.onSmazatZeton(z);
                        }}
                      >
                        <Ikona jmeno="zavrit" velikost={11} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </aside>
  );
}
