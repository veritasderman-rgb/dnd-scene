import type { ClenDruziny } from '../types';

/** Kulatý avatar člena družiny: žeton, jinak portrét, jinak počáteční písmeno v barvě hráče. */
export function AvatarClena({ clen, velikost = 36 }: { clen: ClenDruziny; velikost?: number }) {
  const obrazek = clen.zeton || clen.portret;
  const jmeno = clen.postava || clen.jmeno;
  return (
    <span
      className="km-avatar"
      title={clen.postava ? `${clen.postava} (${clen.jmeno})` : clen.jmeno}
      style={{ width: velikost, height: velikost, borderColor: clen.barva, fontSize: Math.round(velikost * 0.42) }}
    >
      {obrazek ? <img src={obrazek} alt="" draggable={false} loading="lazy" /> : <span style={{ color: clen.barva }}>{jmeno.slice(0, 1).toUpperCase()}</span>}
    </span>
  );
}

/** Řada avatarů družiny (nejvýš `max`, zbytek jako +N). */
export function AvataryDruziny({ druzina, max = 6, velikost = 36 }: { druzina: ClenDruziny[]; max?: number; velikost?: number }) {
  if (!druzina.length) return <span className="km-bez-druziny">Družina zatím nemá hráče</span>;
  const vidi = druzina.slice(0, max);
  return (
    <span className="km-avatary" aria-label={`Družina: ${druzina.map((c) => c.postava || c.jmeno).join(', ')}`}>
      {vidi.map((c) => (
        <AvatarClena key={c.id} clen={c} velikost={velikost} />
      ))}
      {druzina.length > max && (
        <span className="km-avatar km-avatar-vic" style={{ width: velikost, height: velikost }}>
          +{druzina.length - max}
        </span>
      )}
    </span>
  );
}

export function pocet(n: number, jedna: string, dve: string, pet: string) {
  if (n === 1) return `1 ${jedna}`;
  if (n >= 2 && n <= 4) return `${n} ${dve}`;
  return `${n} ${pet}`;
}

export function kdy(iso: string | undefined | null): string {
  if (!iso) return '';
  const t = new Date(iso);
  if (Number.isNaN(t.getTime())) return '';
  const dny = Math.floor((Date.now() - t.getTime()) / 86400000);
  if (dny <= 0) return 'dnes';
  if (dny === 1) return 'včera';
  if (dny < 7) return `před ${dny} dny`;
  return t.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
}
