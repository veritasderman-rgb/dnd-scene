/** Náhodné celé číslo 1…strany pro hody kostkou. */
export function nahodnyHod(strany: number): number {
  try {
    const a = new Uint32Array(1);
    // rejection sampling: hodnoty nad nejvyšším násobkem počtu stran se zahodí, jinak by nízká čísla padala častěji
    const mez = 0x1_0000_0000 - (0x1_0000_0000 % strany);
    do crypto.getRandomValues(a);
    while (a[0] >= mez);
    return (a[0] % strany) + 1;
  } catch (e) {
    console.warn('crypto.getRandomValues selhalo, hod použije Math.random', e);
    return Math.floor(Math.random() * strany) + 1;
  }
}
