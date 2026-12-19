import { normalizovatStatblok } from '../bestiar';
import type { Bestie, Nepritel } from '../types';
import { zetonBestie } from './ilustrace';

/**
 * Nepřítel dobrodružství ze základní bestie – stejná podoba, jakou ukládá Bestiář tlačítkem „Přidat do dobrodružství“
 * (úprava „zaklad“, český název, žeton z ilustrací). Ukládá se přes api.ulozitNepritele.
 */
export function nepritelZBestie(b: Bestie): Omit<Nepritel, 'id'> {
  const staty = normalizovatStatblok({ ...b.staty, nazev: b.nazevCz || b.staty?.nazev || b.nazev });
  return { nazev: staty.nazev, zaklad: b.klic, uprava: 'zaklad', staty, obrazek: zetonBestie(b.klic), kategorie: 'nepritel', poznamky: '' };
}
