import type { Iniciativa, Nepritel, PolozkaIniciativy } from '../types';
import { hodKostkou } from './kostky';

let pocitadlo = 0;
function noveId() {
  pocitadlo += 1;
  return `i${Date.now().toString(36)}${pocitadlo}${Math.random().toString(36).slice(2, 5)}`;
}

/** Vytvoří položky iniciativy: automaticky číslovaná jména, d20 + iniciativa ze statbloku, HP ze statbloku. */
export function vytvoritPolozky(nepratele: Nepritel[], pocty: Record<number, number>, existujici: string[]): PolozkaIniciativy[] {
  const nove: PolozkaIniciativy[] = [];
  const jmena = [...existujici];
  for (const n of nepratele) {
    const kolik = pocty[n.id] ?? 0;
    if (!kolik) continue;
    const zaklad = n.nazev;
    const existuje = (s: string) => jmena.includes(s) || nove.some((x) => x.nazev === s);
    let cislo = 0;
    const re = new RegExp(`^${zaklad.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?: (\\d+))?$`);
    for (const j of jmena) {
      const m = j.match(re);
      if (m) cislo = Math.max(cislo, m[1] ? Number(m[1]) : 1);
    }
    for (let i = 0; i < kolik; i++) {
      let nazev = zaklad;
      if (!(cislo === 0 && kolik === 1)) {
        do {
          cislo += 1;
          nazev = `${zaklad} ${cislo}`;
        } while (existuje(nazev));
      }
      const hp = n.staty?.hp != null && n.staty.hp > 0 ? n.staty.hp : null;
      nove.push({
        id: noveId(),
        nazev,
        hodnota: hodKostkou(20) + (n.staty?.iniciativa ?? 0),
        tokenId: null,
        nepritelId: n.id,
        hrac: false,
        skryta: false,
        hp,
        hpMax: hp,
      });
    }
  }
  return nove;
}

/** Přidá položky do iniciativy, seřadí sestupně a zachová, kdo je na tahu. */
export function pridatSerazene(ini: Iniciativa, nove: PolozkaIniciativy[]): Iniciativa {
  const naTahu = ini.polozky[ini.naTahu]?.id;
  const polozky = [...ini.polozky, ...nove]
    .map((p, i) => ({ p, i }))
    .sort((a, b) => b.p.hodnota - a.p.hodnota || a.i - b.i)
    .map((x) => x.p);
  const idx = naTahu ? polozky.findIndex((p) => p.id === naTahu) : 0;
  return { ...ini, polozky, naTahu: Math.max(0, idx) };
}
