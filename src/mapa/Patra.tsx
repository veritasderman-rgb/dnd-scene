import { Ikona } from './Ikony';

export interface PolozkaPatra {
  id: number;
  nazev: string;
  poradi: number;
}

/** Přepínač pater nad plátnem: záložky map stejné budovy seřazené podle pořadí. */
export function PrepinacPater({
  skupina,
  patra,
  aktivni,
  naTvId,
  onVybrat,
  onNaTv,
  onNastavit,
}: {
  skupina: string;
  patra: PolozkaPatra[];
  aktivni: number;
  naTvId: number | null;
  onVybrat: (id: number) => void;
  onNaTv: () => void;
  onNastavit: () => void;
}) {
  const naTv = naTvId === aktivni;
  return (
    <div className="me-patra" role="tablist" aria-label={`Patra: ${skupina}`}>
      <span className="me-patra-nazev" title={skupina}>
        <Ikona jmeno="patra" velikost={14} />
        {skupina}
      </span>
      {/* nejvyšší patro nahoře = vlevo by mátlo; řadíme vzestupně podle pořadí */}
      {patra.map((x) => (
        <button key={x.id} type="button" role="tab" aria-selected={x.id === aktivni} className={x.id === aktivni ? 'aktivni' : ''} onClick={() => onVybrat(x.id)} title={`Přepnout editor na patro „${x.nazev}“`}>
          {x.nazev}
          {x.id === naTvId && <i className="me-patra-tv" title="Na TV" />}
        </button>
      ))}
      <span className="me-oddelovac" />
      <button type="button" className={`me-patra-ikona ${naTv ? 'zivy' : ''}`} onClick={onNaTv} disabled={naTv} title={naTv ? 'Toto patro je na TV' : 'Ukázat patro na TV'}>
        <Ikona jmeno="tv" velikost={15} />
      </button>
      <button type="button" className="me-patra-ikona" onClick={onNastavit} title="Nastavení patra">
        <Ikona jmeno="tuzka" velikost={14} />
      </button>
    </div>
  );
}
