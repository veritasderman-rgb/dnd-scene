import { useState } from 'react';
import { api } from '../api';
import { TvurceZetonuOkno, obrazkyZDobrodruzstvi } from '../spolecne/TvurceZetonu';
import type { KategorieZetonu, Nepritel, Stul, Token, Zeton } from '../types';

/** Vlastní fotka pro vybrané žetony na mapě (otevře tvůrce žetonu). */
export default function FotkaZetonu({
  id,
  stul,
  vybrane,
  vsechnyZetony,
  onChyba,
  onZeton,
  onPouzit,
  onNepritel,
  onZavrit,
}: {
  id: string;
  stul: Stul;
  /** žetony, kterým se fotka nastaví */
  vybrane: Token[];
  /** všechny žetony na otevřené mapě */
  vsechnyZetony: Token[];
  onChyba: (text: string, e?: unknown) => void;
  /** žeton přibyl do palety */
  onZeton: (z: Zeton) => void;
  /** nastaví obrázek žetonům s těmito id */
  onPouzit: (ids: string[], url: string) => void;
  /** nepříteli se změnil obrázek (po uložení do bestiáře) */
  onNepritel: (n: Nepritel) => void;
  onZavrit: () => void;
}) {
  const prvni = vybrane[0];
  const nid = vybrane.every((t) => t.nepritelId != null && t.nepritelId === prvni.nepritelId) ? (prvni.nepritelId as number) : null;
  const nepritel = nid != null ? (stul.nepratele ?? []).find((n) => n.id === nid) ?? null : null;
  const dalsi = nepritel ? vsechnyZetony.filter((t) => t.nepritelId === nid && !vybrane.some((v) => v.id === t.id)) : [];
  const [doBestiare, setDoBestiare] = useState(true);
  const [ostatni, setOstatni] = useState(false);
  const vice = vybrane.length > 1;

  const dodatek = nepritel ? (
    <>
      <label>
        <input type="checkbox" checked={doBestiare} onChange={(e) => setDoBestiare(e.target.checked)} />
        <span>Uložit i jako obrázek nepřítele v bestiáři (nové žetony ho převezmou)</span>
      </label>
      {dalsi.length > 0 && (
        <label>
          <input type="checkbox" checked={ostatni} onChange={(e) => setOstatni(e.target.checked)} />
          <span>
            Změnit i ostatní žetony tohoto nepřítele na této mapě ({dalsi.length})
          </span>
        </label>
      )}
    </>
  ) : undefined;

  return (
    <TvurceZetonuOkno
      id={id}
      nazev={vice ? 'Žeton' : prvni.nazev}
      barva={prvni.barva}
      kategorie={prvni.kategorie as KategorieZetonu}
      upravitNazev
      nadpis={vice ? `Vlastní fotka pro ${vybrane.length} žetonů` : `Vlastní fotka: ${prvni.nazev || 'žeton'}`}
      dobrodruzstvi={obrazkyZDobrodruzstvi(stul)}
      potvrdit={vice ? `Použít na všechny vybrané (${vybrane.length})` : 'Použít na žeton'}
      dodatek={dodatek}
      onChyba={onChyba}
      onZavrit={onZavrit}
      onHotovo={async (url, _puvodni, z) => {
        onZeton(z);
        const ids = vybrane.map((t) => t.id);
        if (nepritel && ostatni) ids.push(...dalsi.map((t) => t.id));
        onPouzit(ids, url);
        if (nepritel && doBestiare) {
          try {
            await api.ulozitNepritele(id, { ...nepritel, obrazek: url });
            onNepritel({ ...nepritel, obrazek: url });
          } catch (e) {
            onChyba('Obrázek se nepodařilo uložit nepříteli v bestiáři', e);
          }
        }
      }}
    />
  );
}
