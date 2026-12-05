import { useMemo, useRef, useState } from 'react';
import Tip from '../spolecne/Tip';
import type { KategorieZetonu, MapaPrehled, Nepritel, SadaNepratel, Zeton } from '../types';
import type { HracZeton } from './zetonyHracu';
import { crText } from '../bestiar';
import { Ikona } from './Ikony';
import { MIME_ZETON } from './PlatnoEditoru';
import { BARVY_KATEGORII, KATEGORIE, NAZVY_KATEGORII, NAZVY_KATEGORII_JEDN, inicialy } from './tokeny';
import { pocetVSade, popisSady } from './Sady';

interface Props {
  mapy: MapaPrehled[];
  /** skupina pater (budova) podle id mapy – pro seskupení dlouhého seznamu */
  skupinyMap?: Record<number, string>;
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
  /* hráči dobrodružství (nepovinné) */
  hraci?: HracZeton[];
  /** id hráčů, kteří už mají žeton na otevřené mapě */
  hraciNaMape?: Set<string>;
  onPolozitHrace?: (h: HracZeton) => void;
  /* nepřátelé dobrodružství */
  nepratele: Nepritel[];
  nahodneHp: boolean;
  onNahodneHp: (v: boolean) => void;
  onPolozitNepritele: (n: Nepritel) => void;
  odkazBestiar: string;
  odkazGenerator: string;
  /* sady nepřátel (nepovinné – bez nich se sekce neukáže) */
  sady?: SadaNepratel[];
  onNovaSada?: () => void;
  onUpravitSadu?: (s: SadaNepratel) => void;
  onSmazatSadu?: (s: SadaNepratel) => void;
  onPolozitSadu?: (s: SadaNepratel) => void;
}

const bezDiakritiky = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function LevyPanel(p: Props) {
  const souborMapy = useRef<HTMLInputElement>(null);
  const souborZetonu = useRef<HTMLInputElement>(null);
  const [kategorie, setKategorie] = useState<KategorieZetonu>('nepritel');
  const [hledat, setHledat] = useState('');
  const [hledatMapu, setHledatMapu] = useState('');
  const [filtr, setFiltr] = useState<KategorieZetonu | 'vse'>('vse');
  const q = bezDiakritiky(hledat.trim());
  const zetonyFiltr = filtr === 'vse' ? p.zetony : p.zetony.filter((z) => z.kategorie === filtr);
  const zetony = q ? zetonyFiltr.filter((z) => bezDiakritiky(z.nazev).includes(q)) : zetonyFiltr;
  const nepratele = filtr !== 'vse' && filtr !== 'nepritel' ? [] : q ? p.nepratele.filter((n) => bezDiakritiky(n.nazev).includes(q)) : p.nepratele;
  const mnohoZetonu = p.zetony.length + p.nepratele.length > 8;
  const qm = bezDiakritiky(hledatMapu.trim());
  const dlouhySeznam = p.mapy.length > 6;
  const skupinyMapSeznam = useMemo(() => {
    const filtrovane = qm ? p.mapy.filter((m) => bezDiakritiky(m.nazev).includes(qm) || bezDiakritiky(p.skupinyMap?.[m.id] ?? '').includes(qm)) : p.mapy;
    const mapaSkupin = new Map<string, MapaPrehled[]>();
    for (const m of filtrovane) {
      const g = dlouhySeznam ? p.skupinyMap?.[m.id] ?? '' : '';
      mapaSkupin.set(g, [...(mapaSkupin.get(g) ?? []), m]);
    }
    // skupiny pater (budovy) seřazené abecedně, samostatné mapy nakonec
    return [...mapaSkupin.entries()].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'cs')));
  }, [p.mapy, p.skupinyMap, qm, dlouhySeznam]);

  return (
    <aside className="me-levy">
      <section className="me-sekce me-sekce-mapy">
        <div className="me-sekce-hlava">
          <h2>
            <Ikona jmeno="mapa" velikost={15} /> Mapy
            <Tip nadpis="Mapy dobrodružství" strana="dole">
              Každá mapa má vlastní mřížku, mlhu války a žetony. Klikem mapu otevřeš v editoru. Mapy se stejným názvem budovy (záložka Efekty, Patro) se spojí do pater a seskupí se zde.
            </Tip>
          </h2>
          <span className="me-pocet">{p.mapy.length}</span>
        </div>
        <div className="me-pridat-radek">
          <button type="button" className="me-tl male zlate" onClick={() => souborMapy.current?.click()} title="Nahrát obrázek mapy z počítače" aria-label="Nahrát mapu z počítače">
            <Ikona jmeno="nahrat" velikost={15} /> Nahrát
          </button>
          <button type="button" className="me-tl male" onClick={p.onMapaYoutube} title="Animovaná mapa z YouTube (smyčka videa jako podklad)" aria-label="Přidat animovanou mapu z YouTube">
            <Ikona jmeno="youtube" velikost={15} />
          </button>
          <button type="button" className="me-tl male" onClick={p.onMapaOdkaz} title="Mapa z odkazu na obrázek" aria-label="Přidat mapu z odkazu">
            <Ikona jmeno="odkaz" velikost={15} />
          </button>
          <button type="button" className="me-tl male" onClick={p.onMapaKnihovna} title="Mapa z knihovny (volně dostupné bojové mapy)" aria-label="Přidat mapu z knihovny">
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
        {dlouhySeznam && (
          <label className="me-kn-hledat male">
            <Ikona jmeno="hledat" velikost={14} />
            <input value={hledatMapu} onChange={(e) => setHledatMapu(e.target.value)} placeholder="Hledat mapu…" aria-label="Hledat mapu" />
          </label>
        )}
        <div className="me-seznam-map">
          {dlouhySeznam && qm && !skupinyMapSeznam.length && <p className="me-prazdno">Žádná mapa neodpovídá hledání.</p>}
          {!p.mapy.length && <p className="me-prazdno">Zatím žádná mapa. Nahraj obrázek, vyber z knihovny, nebo si ji vygeneruj v <a href={p.odkazGenerator}>generátoru</a>.</p>}
          {skupinyMapSeznam.map(([skupina, mapyVSkupine]) => (
            <div key={skupina || '_'} className="me-skupina-map">
              {dlouhySeznam && skupina && <h3 className="me-skupina-map-nazev"><Ikona jmeno="patra" velikost={12} /> {skupina}</h3>}
              {mapyVSkupine.map((m) => (
            <div
              key={m.id}
              className={`me-mapa-polozka ${m.id === p.mapaId ? 'aktivni' : ''}`}
              onClick={() => p.onVybratMapu(m.id)}
              role="button"
              tabIndex={0}
              aria-label={`Otevřít mapu ${m.nazev}`}
              aria-current={m.id === p.mapaId ? 'true' : undefined}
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
                <button type="button" title="Přejmenovat mapu" aria-label="Přejmenovat mapu" onClick={() => p.onPrejmenovatMapu(m)}>
                  <Ikona jmeno="tuzka" velikost={14} />
                </button>
                <button type="button" title="Duplikovat mapu" aria-label="Duplikovat mapu" onClick={() => p.onDuplikovatMapu(m)}>
                  <Ikona jmeno="kopie" velikost={14} />
                </button>
                <button type="button" title="Smazat mapu" aria-label="Smazat mapu" className="nebezpecne" onClick={() => p.onSmazatMapu(m)}>
                  <Ikona jmeno="kos" velikost={14} />
                </button>
              </div>
            </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="me-sekce me-sekce-zetony">
        <div className="me-sekce-hlava">
          <h2>
            <Ikona jmeno="zeton" velikost={15} /> Žetony
            <Tip nadpis="Paleta žetonů">
              Žeton přetáhni na mapu, nebo na něj klikni a objeví se uprostřed. Kategorie (hráči, nepřátelé, NPC, objekty) určuje barvu rámečku. Nepřátele z bestiáře a jejich sady najdeš v paletě níže.
            </Tip>
          </h2>
          <span className="me-pocet">{p.zetony.length}</span>
        </div>
        <div className="me-pridat-radek">
          <button type="button" className="me-tl male zlate" onClick={() => souborZetonu.current?.click()} title={`Nahrát obrázek žetonu (kategorie: ${NAZVY_KATEGORII_JEDN[kategorie]})`}>
            <Ikona jmeno="nahrat" velikost={15} /> Nahrát
          </button>
          <button type="button" className="me-tl male" onClick={() => p.onZetonOdkaz(kategorie)} title="Žeton z odkazu na obrázek" aria-label="Přidat žeton z odkazu">
            <Ikona jmeno="odkaz" velikost={15} />
          </button>
          <button type="button" className="me-tl male" onClick={p.onZetonKnihovna} title="Žetony z knihovny" aria-label="Přidat žetony z knihovny">
            <Ikona jmeno="kniha" velikost={15} />
          </button>
          <button type="button" className="me-tl male" onClick={p.onRychlyZeton} title="Rychlý žeton bez obrázku (jméno + barva)" aria-label="Vytvořit rychlý žeton">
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
        <small className="me-mini-popisek">Nahrávat jako:</small>
        <div className="me-kategorie-volba" role="group" aria-label="Kategorie pro nově nahrané žetony" title="Kategorie pro nově nahrané žetony">
          {KATEGORIE.map((k) => (
            <button key={k} type="button" className={kategorie === k ? 'aktivni' : ''} onClick={() => setKategorie(k)}>
              <i style={{ background: BARVY_KATEGORII[k] }} />
              {NAZVY_KATEGORII_JEDN[k]}
            </button>
          ))}
        </div>
        {mnohoZetonu && (
          <>
            <label className="me-kn-hledat male">
              <Ikona jmeno="hledat" velikost={14} />
              <input value={hledat} onChange={(e) => setHledat(e.target.value)} placeholder="Hledat žeton…" aria-label="Hledat žeton" />
            </label>
            <small className="me-mini-popisek">Zobrazit v paletě:</small>
            <div className="me-filtr-kategorii" role="group" aria-label="Filtr podle kategorie">
              <button type="button" className={filtr === 'vse' ? 'aktivni' : ''} onClick={() => setFiltr('vse')} title="Ukázat všechny žetony">
                Vše
              </button>
              {KATEGORIE.map((k) => (
                <button key={k} type="button" className={filtr === k ? 'aktivni' : ''} onClick={() => setFiltr(filtr === k ? 'vse' : k)} title={`Jen kategorie: ${NAZVY_KATEGORII[k]}`}>
                  <i style={{ background: BARVY_KATEGORII[k] }} />
                  {NAZVY_KATEGORII[k]}
                </button>
              ))}
            </div>
          </>
        )}
        <div className="me-paleta">
          {p.hraci && p.hraci.length > 0 && (
            <div className="me-paleta-skupina me-hraci-skupina">
              <h3>
                <i style={{ background: BARVY_KATEGORII.hrac }} />
                Družina
                <Tip nadpis="Družina (hráči dobrodružství)">
                  Družina z panelu Hráči. Přetažením na mapu (nebo klikem) vznikne žeton propojený s hráčem, takže ho na telefonu smí posouvat. Kdo už na mapě je, má zelenou tečku a klik ho jen vybere.
                </Tip>
              </h3>
              <div className="me-paleta-mrizka">
                {p.hraci.map((h) => {
                  const nazev = h.postava || h.jmeno;
                  const obr = h.zeton || h.portret;
                  const naMape = p.hraciNaMape?.has(String(h.id));
                  return (
                    <div
                      key={h.id}
                      className="me-paleta-zeton"
                      draggable
                      title={`${nazev}${h.postava && h.jmeno ? ` (hraje ${h.jmeno})` : ''} – přetáhni na mapu, nebo klikni${naMape ? ' (na mapě už je)' : ''}`}
                      onDragStart={(e) => {
                        e.dataTransfer.setData(MIME_ZETON, JSON.stringify({ hrac: h.id }));
                        e.dataTransfer.effectAllowed = 'copy';
                        const img = e.currentTarget.querySelector('.me-paleta-obr');
                        if (img) e.dataTransfer.setDragImage(img, 22, 22);
                      }}
                      onClick={() => p.onPolozitHrace?.(h)}
                    >
                      <span className={`me-paleta-obr ${h.zeton ? 'me-hrac-zeton' : ''}`} style={{ borderColor: h.zeton ? 'transparent' : h.barva }}>
                        {obr ? <img src={obr} alt="" draggable={false} loading="lazy" /> : <b className="me-paleta-inicialy" style={{ background: h.barva }}>{inicialy(nazev)}</b>}
                      </span>
                      <span className="me-paleta-nazev">{nazev}</span>
                      {naMape && <span className="me-hrac-na-mape" title="Na této mapě už je" />}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          <div className="me-paleta-skupina me-nepratele-skupina">
            <h3>
              <i style={{ background: BARVY_KATEGORII.nepritel }} />
              Nepřátelé dobrodružství
              <Tip nadpis="Nepřátelé dobrodružství">
                Nepřátelé, které jsi přidal v bestiáři (SRD, varianty, vlastní). Přetažením na mapu vznikne žeton se jejich životy a obranou. „Náhodné HP“ hodí životy podle vzorce.
              </Tip>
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
                Zatím žádní. V <a href={p.odkazBestiar}>bestiáři</a> přidej nestvůry ze SRD, jejich slabší či silnější varianty, nebo vlastní nepřátele. Objeví se tady a přetáhneš je na mapu.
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
                <Tip nadpis="Sady nepřátel">Předpřipravená skupina (např. 4 goblini a šéf). Jedním přetažením na mapu se celá rozestaví kolem místa puštění.</Tip>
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
