/**
 * Spustí `fn` po dvou vykreslených snímcích (aby se CSS přechod spustil i při prvním vykreslení).
 * Když se snímky nevykreslují (TV je v nezobrazené záložce prohlížeče, rAF je pozastavený), doběhne to po krátké
 * prodlevě i bez nich – jinak by karta NPC, hádanka nebo handout zůstaly na TV ukázané, i když už mají zmizet.
 */
export function poSnimku(fn: () => void, nahradaMs = 500): () => void {
  let hotovo = false;
  const spustit = () => {
    if (hotovo) return;
    hotovo = true;
    clearTimeout(t);
    fn();
  };
  let r2 = 0;
  const r1 = requestAnimationFrame(() => {
    r2 = requestAnimationFrame(spustit);
  });
  const t = setTimeout(spustit, nahradaMs);
  return () => {
    hotovo = true;
    cancelAnimationFrame(r1);
    cancelAnimationFrame(r2);
    clearTimeout(t);
  };
}
