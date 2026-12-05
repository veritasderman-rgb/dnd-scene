import { useCallback, useEffect, useState } from 'react';
import { apiZalohy, ChybaApi, velikostText } from '../api';
import type { ZalohaDobrodruzstvi } from '../types';
import './zalohy.css';

function datum(iso: string) {
  return new Date(iso).toLocaleString('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function pred(iso: string) {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return 'právě teď';
  if (min < 60) return `před ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `před ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'včera' : `před ${d} dny`;
}

/**
 * Zálohy jednoho dobrodružství uložené na serveru: seznam, ruční záloha, stažení, obnovení jako nové dobrodružství, smazání.
 * Samostatná komponenta – stačí id dobrodružství. Otevření seznamu zároveň udělá automatickou zálohu,
 * pokud je poslední starší než 24 hodin a dobrodružství se od ní změnilo.
 */
export function ZalohyDobrodruzstvi({ id }: { id: string }) {
  const [zalohy, setZalohy] = useState<ZalohaDobrodruzstvi[] | null>(null);
  const [pracuje, setPracuje] = useState<string | null>(null);
  const [hlaska, setHlaska] = useState<{ text: string; chyba?: boolean; odkaz?: string } | null>(null);
  const [vse, setVse] = useState(false);

  const nacist = useCallback(async () => {
    try {
      setZalohy(await apiZalohy.seznam(id));
    } catch (e) {
      setZalohy([]);
      setHlaska({ text: e instanceof ChybaApi ? e.message : 'Zálohy se nepodařilo načíst', chyba: true });
    }
  }, [id]);

  useEffect(() => {
    setZalohy(null);
    setHlaska(null);
    setVse(false);
    nacist();
  }, [nacist]);

  const akce = async (klic: string, f: () => Promise<unknown>) => {
    setPracuje(klic);
    setHlaska(null);
    try {
      await f();
    } catch (e) {
      setHlaska({ text: e instanceof ChybaApi ? e.message : 'Něco se nepovedlo', chyba: true });
    }
    setPracuje(null);
  };

  const rucnich = zalohy?.filter((z) => z.druh === 'rucni').length ?? 0;

  return (
    <div className="zal">
      <div className="zal-hlava">
        <p>
          Automaticky se zálohuje jednou denně, když se dobrodružství změnilo. Drží se 7 denních a 4 týdenní automatické zálohy a až 20 ručních.
          Zálohy se nepočítají do úložiště účtu.
        </p>
        <button
          type="button"
          className="zal-tl zlate"
          disabled={pracuje !== null}
          onClick={() => akce('nova', async () => {
            const r = await apiZalohy.zalohovat(id);
            setZalohy(r.zalohy);
            setHlaska({ text: `Záloha je uložená (${velikostText(r.velikost)}).` });
          })}
        >
          {pracuje === 'nova' ? 'Zálohuji…' : 'Zálohovat teď'}
        </button>
      </div>
      {hlaska && (
        <p className={hlaska.chyba ? 'zal-chyba' : 'zal-info'} role="status">
          {hlaska.text}
          {hlaska.odkaz && (
            <>
              {' '}
              <a href={hlaska.odkaz}>Otevřít ovladač nového dobrodružství →</a>
            </>
          )}
        </p>
      )}
      {zalohy === null ? (
        <p className="zal-prazdne">Načítám zálohy…</p>
      ) : zalohy.length === 0 ? (
        <p className="zal-prazdne">Zatím tu žádná záloha není.</p>
      ) : (
        <ul className="zal-seznam">
          {(vse ? zalohy : zalohy.slice(0, 6)).map((z) => (
            <li key={z.id}>
              <div className="zal-popis">
                <b>
                  {datum(z.vytvoreno)}
                  <span className={`zal-druh ${z.druh}`}>{z.druh === 'auto' ? 'automatická' : 'ruční'}</span>
                </b>
                <small>
                  {pred(z.vytvoreno)} · {velikostText(z.velikost)}
                  {z.druh === 'rucni' && z.popis && z.popis !== 'Ruční záloha' ? ` · ${z.popis}` : ''}
                </small>
              </div>
              <div className="zal-akce">
                <button type="button" className="zal-tl maly" disabled={pracuje !== null} onClick={() => akce(`st${z.id}`, () => apiZalohy.stahnout(id, z.id))}>
                  Stáhnout
                </button>
                <button
                  type="button"
                  className="zal-tl maly"
                  disabled={pracuje !== null}
                  title="Vytvoří z této zálohy nové dobrodružství; to současné zůstane beze změny"
                  onClick={() => {
                    if (!confirm(`Obnovit zálohu z ${datum(z.vytvoreno)} jako NOVÉ dobrodružství? Současné dobrodružství zůstane beze změny.`)) return;
                    akce(`ob${z.id}`, async () => {
                      const r = await apiZalohy.obnovit(id, z.id);
                      setHlaska({ text: `Hotovo – záloha je obnovená jako nové dobrodružství${r.kampanNazev ? ` v kampani ${r.kampanNazev}` : ''}.`, odkaz: `/ovladac/${r.id}` });
                    });
                  }}
                >
                  {pracuje === `ob${z.id}` ? 'Obnovuji…' : 'Obnovit jako nové'}
                </button>
                <button
                  type="button"
                  className="zal-tl maly nebezpecne"
                  disabled={pracuje !== null}
                  aria-label={`Smazat zálohu z ${datum(z.vytvoreno)}`}
                  onClick={() => {
                    if (!confirm('Smazat tuto zálohu? Nejde to vrátit.')) return;
                    akce(`sm${z.id}`, async () => {
                      await apiZalohy.smazat(id, z.id);
                      setZalohy((p) => p?.filter((x) => x.id !== z.id) ?? null);
                    });
                  }}
                >
                  Smazat
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!vse && zalohy && zalohy.length > 6 && (
        <button type="button" className="zal-tl maly zal-vse" onClick={() => setVse(true)}>
          Zobrazit všechny zálohy ({zalohy.length})
        </button>
      )}
      {rucnich >= 20 && <p className="zal-prazdne">Máte 20 ručních záloh – další ruční záloha smaže tu nejstarší.</p>}
    </div>
  );
}

export default ZalohyDobrodruzstvi;
