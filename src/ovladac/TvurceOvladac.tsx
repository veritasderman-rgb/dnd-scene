import { createPortal } from 'react-dom';
import TvurceZetonu, { obrazkyZDobrodruzstvi } from '../spolecne/TvurceZetonu';
import type { Obal, TvurceProps } from '../spolecne/TvurceZetonu';
import { Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';

/** Okno tvůrce žetonu v ovladači: spodní list (Sheet) přes celou výšku. */
const ObalSheet: Obal = ({ nadpis, onZavrit, children }) => (
  <Sheet nadpis={nadpis} onZavrit={onZavrit} plny siroky>
    {children}
  </Sheet>
);

/** Tvůrce žetonu pro ovladač: dosadí id dobrodružství, hlášení chyb a obrázky z dobrodružství. */
export function TvurceZetonuOvladac({ c, ...p }: { c: Ctx } & Omit<TvurceProps, 'id' | 'onChyba' | 'obal'>) {
  return createPortal(<TvurceZetonu id={c.id} onChyba={c.chyba} dobrodruzstvi={obrazkyZDobrodruzstvi(c.stul)} obal={ObalSheet} {...p} />, document.body);
}
