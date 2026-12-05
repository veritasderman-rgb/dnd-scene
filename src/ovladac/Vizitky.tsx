import { useRef, useState, useSyncExternalStore } from 'react';
import { api } from '../api';
import { zmensitObrazek } from '../obrazky';
import { DOVEDNOSTI } from './TajnyHod';
import type { Ctx } from './Komponenty';

function iniciala(jmeno: string) {
  const s = jmeno.trim().split(/\s+/).filter(Boolean);
  if (!s.length) return '?';
  return (s.length > 1 ? s[0][0] + s[s.length - 1][0] : s[0].slice(0, 2)).toUpperCase();
}

/** Údaje vizitky a bonusů, které se upravují ve formuláři hráče. */
export interface ProfilHrace {
  portret: string | null;
  citat: string;
  popis: string;
  bonusy: Record<string, number>;
}

export function PortretNahled({ jmeno, obrazek, barva }: { jmeno: string; obrazek: string | null; barva?: string }) {
  return (
    <span className="npc-portret velky" style={barva ? { borderColor: barva } : undefined}>
      {obrazek ? <img src={obrazek} alt="" draggable={false} loading="lazy" /> : <span className="npc-inic">{iniciala(jmeno)}</span>}
    </span>
  );
}

/** Editor vizitky (portrét z nahrání, URL nebo žetonů, citát, popis) a bonusů pro tajné hody. */
export function ProfilEditor({ c, jmeno, barva, profil, onZmena }: { c: Ctx; jmeno: string; barva: string; profil: ProfilHrace; onZmena: (p: ProfilHrace) => void }) {
  const [url, setUrl] = useState('');
  const [paleta, setPaleta] = useState(false);
  const [nahrava, setNahrava] = useState(false);
  const vstup = useRef<HTMLInputElement>(null);

  const obrazky: { url: string; nazev: string }[] = [];
  const videno = new Set<string>();
  for (const z of c.stul.zetony) if (!videno.has(z.url)) (videno.add(z.url), obrazky.push({ url: z.url, nazev: z.nazev }));
  for (const n of c.stul.nepratele) if (n.obrazek && !videno.has(n.obrazek)) (videno.add(n.obrazek), obrazky.push({ url: n.obrazek, nazev: n.nazev }));
  for (const n of c.stul.npc) if (n.obrazek && !videno.has(n.obrazek)) (videno.add(n.obrazek), obrazky.push({ url: n.obrazek, nazev: n.jmeno }));

  const nahrat = async (file: File | undefined) => {
    if (vstup.current) vstup.current.value = '';
    if (!file) return;
    setNahrava(true);
    try {
      const { blob } = await zmensitObrazek(file, 1024);
      const z = await api.nahratZeton(c.id, blob, jmeno.trim() || file.name.replace(/\.[^.]+$/, '') || 'Hráč', 'postava');
      onZmena({ ...profil, portret: z.url });
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se nahrát portrét', e);
    }
    setNahrava(false);
  };

  const nastavitBonus = (klic: string, text: string) => {
    const b = { ...profil.bonusy };
    const v = Number(text.replace(',', '.').replace('−', '-'));
    if (text.trim() === '' || !Number.isFinite(v)) delete b[klic];
    else b[klic] = Math.max(-10, Math.min(30, Math.round(v)));
    onZmena({ ...profil, bonusy: b });
  };

  /** rychlost se ukládá ve stopách (bonusy.rychlost), PJ ji zadává v metrech (1,5 m = 1 políčko) */
  const nastavitRychlost = (text: string) => {
    const b = { ...profil.bonusy };
    const m = Number(text.replace(',', '.'));
    if (text.trim() === '' || !Number.isFinite(m) || m <= 0) delete b.rychlost;
    else b.rychlost = Math.max(5, Math.min(120, Math.round(m / 0.3 / 5) * 5));
    onZmena({ ...profil, bonusy: b });
  };

  return (
    <>
      <div className="ov-podnadpis">Vizitka postavy</div>
      <div className="npc-form-portret">
        <PortretNahled jmeno={jmeno} obrazek={profil.portret} barva={barva} />
        <div className="npc-form-tl">
          <input ref={vstup} type="file" accept="image/*" hidden onChange={(e) => nahrat(e.target.files?.[0])} />
          <button type="button" className="ov-tl" disabled={nahrava} onClick={() => vstup.current?.click()}>
            {nahrava ? 'Nahrávám…' : 'Nahrát portrét'}
          </button>
          <button type="button" className={`ov-tl ${paleta ? 'aktivni' : ''}`} onClick={() => setPaleta((p) => !p)}>
            Z žetonů
          </button>
          {profil.portret && (
            <button type="button" className="ov-tl nebezpecne" onClick={() => onZmena({ ...profil, portret: null })}>
              Odebrat
            </button>
          )}
        </div>
      </div>
      {paleta &&
        (obrazky.length === 0 ? (
          <p className="ov-prazdno">V dobrodružství zatím nejsou žádné žetony s obrázkem.</p>
        ) : (
          <div className="npc-paleta">
            {obrazky.map((o) => (
              <button key={o.url} type="button" className={`npc-paleta-pol ${profil.portret === o.url ? 'aktivni' : ''}`} title={o.nazev} aria-label={o.nazev} onClick={() => { onZmena({ ...profil, portret: o.url }); setPaleta(false); }}>
                <img src={o.url} alt="" loading="lazy" draggable={false} />
              </button>
            ))}
          </div>
        ))}
      <label className="ov-pole">
        <span>Nebo adresa portrétu (URL)</span>
        <div className="npc-url">
          <input type="url" inputMode="url" value={url} placeholder="https://…" onChange={(e) => setUrl(e.target.value)} />
          <button type="button" className="ov-tl" disabled={!/^https?:\/\//i.test(url.trim())} onClick={() => { onZmena({ ...profil, portret: url.trim() }); setUrl(''); }}>
            Použít
          </button>
        </div>
      </label>
      <label className="ov-pole">
        <span>Citát</span>
        <input type="text" value={profil.citat} maxLength={160} onChange={(e) => onZmena({ ...profil, citat: e.target.value })} placeholder="„Meč mluví za mě.“" />
      </label>
      <label className="ov-pole">
        <span>Popis</span>
        <textarea rows={3} value={profil.popis} maxLength={400} onChange={(e) => onZmena({ ...profil, popis: e.target.value })} placeholder="Rasa, povolání, vzhled, příběh…" />
      </label>

      <div className="ov-podnadpis">Bonusy pro tajné hody</div>
      <p className="ov-napoveda" style={{ marginTop: 0 }}>Celkový bonus postavy (dovednost nebo záchrana). Prázdné pole = +0.</p>
      <div className="hr-bonusy">
        {DOVEDNOSTI.map((d) => (
          <label key={d.klic} className="hr-bonus">
            <span>{d.zkratka}</span>
            <input
              type="number"
              inputMode="numeric"
              value={profil.bonusy[d.klic] ?? ''}
              placeholder="0"
              onChange={(e) => nastavitBonus(d.klic, e.target.value)}
              aria-label={`Bonus: ${d.nazev}`}
            />
          </label>
        ))}
      </div>

      <div className="ov-podnadpis">Rychlost v boji</div>
      <label className="ov-pole">
        <span>Rychlost chůze (m)</span>
        <input
          type="number"
          inputMode="decimal"
          step="1.5"
          min="1.5"
          max="36"
          value={profil.bonusy.rychlost ? String(Math.round(profil.bonusy.rychlost * 0.3 * 10) / 10) : ''}
          placeholder="9"
          onChange={(e) => nastavitRychlost(e.target.value)}
          aria-label="Rychlost chůze v metrech"
        />
      </label>
      <p className="ov-napoveda" style={{ marginTop: 0 }}>Prázdné pole = 9 m (6 políček na tah). Hlídání pohybu v boji s ní počítá; hráč si ji může nastavit i sám v telefonu.</p>
    </>
  );
}

/* ---- představení družiny: vizitky všech hráčů po sobě, časovač běží i po zavření panelu ---- */

const ODSTUP_MS = 6000;
let bezi: { celkem: number; hotovo: number } | null = null;
let casovace: ReturnType<typeof setTimeout>[] = [];
const posluchaci = new Set<() => void>();
const oznamit = () => posluchaci.forEach((f) => f());

export function zrusitPredstaveni() {
  casovace.forEach(clearTimeout);
  casovace = [];
  bezi = null;
  oznamit();
}

export function predstavitDruzinu(c: Ctx, ids: number[]) {
  zrusitPredstaveni();
  if (!ids.length) return;
  bezi = { celkem: ids.length, hotovo: 0 };
  oznamit();
  ids.forEach((hracId, i) => {
    casovace.push(
      setTimeout(() => {
        api.udalost(c.id, { typ: 'vizitka', hracId }).catch((e) => c.chyba('Nepodařilo se ukázat vizitku na TV', e));
        if (bezi) bezi = { ...bezi, hotovo: i + 1 };
        if (i === ids.length - 1) {
          casovace = [];
          setTimeout(() => {
            if (bezi && bezi.hotovo === bezi.celkem) {
              bezi = null;
              oznamit();
            }
          }, 1000);
        }
        oznamit();
      }, i === 0 ? 0 : i * ODSTUP_MS),
    );
  });
}

export function usePredstaveni() {
  return useSyncExternalStore(
    (f) => {
      posluchaci.add(f);
      return () => posluchaci.delete(f);
    },
    () => bezi,
  );
}
