import type { PravidlaBoje } from '../types';
import { Prepinac, Segment, Sheet } from './Komponenty';

/** Rychlé nastavení pravidel boje (⚙): úhlopříčky, hlídání pohybu, hráči jen na tahu, dosah na TV. */
export default function BojTahPravidla({ pravidla, onZmena, onZavrit }: { pravidla: PravidlaBoje; onZmena: (p: PravidlaBoje) => void; onZavrit: () => void }) {
  const z = (p: Partial<PravidlaBoje>) => onZmena({ ...pravidla, ...p });
  return (
    <Sheet nadpis="Pravidla boje" onZavrit={onZavrit}>
      <div className="bt-pravidla">
        <div>
          <h4>Úhlopříčky</h4>
          <Segment
            vybrano={pravidla.diagonaly}
            onVyber={(k) => z({ diagonaly: k })}
            hodnoty={[
              { klic: '5', popisek: 'Každá 1,5 m' },
              { klic: '5-10-5', popisek: 'Střídavě 1,5 / 3 m' },
            ]}
          />
          <p>Pravidla 2024 počítají úhlopříčku jako jedno políčko. Varianta 5-10-5 každou druhou úhlopříčku počítá za dvě.</p>
        </div>
        <div>
          <h4>Hlídání pohybu</h4>
          <Segment
            vybrano={pravidla.hlidatPohyb}
            onVyber={(k) => z({ hlidatPohyb: k })}
            hodnoty={[
              { klic: 'vypnuto', popisek: 'Vypnuto' },
              { klic: 'varovat', popisek: 'Varovat' },
              { klic: 'blokovat', popisek: 'Blokovat' },
            ]}
          />
          <p>Varovat: pohyb nad limit se jen označí červeně. Blokovat: hráč se nad limit nepohne (telefon žeton vrátí zpět).</p>
        </div>
        <Prepinac zapnuto={pravidla.hraciJenNaTahu} onZmena={(v) => z({ hraciJenNaTahu: v })} popisek="Hráči hýbou jen na svém tahu" />
        <Prepinac zapnuto={pravidla.ukazatDosahNaTv} onZmena={(v) => z({ ukazatDosahNaTv: v })} popisek="Ukázat dosah pohybu na TV" />
      </div>
    </Sheet>
  );
}
