import { describe, expect, it } from 'vitest';
import { denDopredu, poradiDne, posunoutDatum, SHIELDMEET } from './harptos';

describe('poradiDne', () => {
  it('roste po jedné přes svátky, konec roku i přestupný rok', () => {
    let d = { rok: 1491, mesic: 0, den: 1, svatek: null as string | null };
    const videno = new Set<string>();
    for (let i = 0; i < 365 * 5 + 2; i++) {
      const dalsi = denDopredu(d);
      expect(poradiDne(dalsi) - poradiDne(d), JSON.stringify(d)).toBe(1);
      if (dalsi.svatek) videno.add(dalsi.svatek);
      d = dalsi;
    }
    expect(videno.has(SHIELDMEET)).toBe(true);
  });
  it('rok má 365 dní, přestupný 366', () => {
    const leden = (rok: number) => poradiDne({ rok, mesic: 0, den: 1, svatek: null });
    expect(leden(1492) - leden(1491)).toBe(365);
    expect(leden(1493) - leden(1492)).toBe(366);
  });
  it('posune datum o víc dní včetně svátku mezi měsíci', () => {
    expect(posunoutDatum({ rok: 1491, mesic: 0, den: 25, svatek: null as string | null }, 10)).toMatchObject({ mesic: 1, den: 4, svatek: null });
  });
});
