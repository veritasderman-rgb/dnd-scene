import type { KampanCtx } from '../pages/Kampan';
import { AvatarClena } from './spolecne';

/** Sekce „Družina“: hráči, kteří putují s kampaní. Správa hráčů (odkazy, portréty, bonusy) je v ovladači aktivního dobrodružství. */
export default function DruzinaKampane({ c }: { c: KampanCtx }) {
  const { kampan, druzina } = c.detail;
  return (
    <section className="dm-panel km-sekce km-druzina" aria-labelledby="km-druzina-nadpis">
      <div className="km-sekce-hlava">
        <h2 id="km-druzina-nadpis">Družina</h2>
        {kampan.aktivniStul && (
          <div className="km-sekce-tl">
            {druzina.length > 0 && (
              <button type="button" className="dm-tl maly" onClick={() => c.polozit()}>
                Položit družinu na mapu
              </button>
            )}
            <a className="dm-tl maly" href={`/ovladac/${kampan.aktivniStul}#hraci`}>
              Spravovat hráče
            </a>
          </div>
        )}
      </div>
      {druzina.length === 0 ? (
        <p className="dm-tlumene">
          Družina zatím nemá hráče.{' '}
          {kampan.aktivniStul ? 'Přidej je v ovladači aktivního dobrodružství – noví hráči se k družině připojí sami.' : 'Nejdřív přidej do kampaně dobrodružství.'}
        </p>
      ) : (
        <ul className="km-clenove">
          {druzina.map((h) => (
            <li key={h.id} className="km-clen" style={{ borderColor: `${h.barva}66` }}>
              <AvatarClena clen={h} velikost={52} />
              <div className="km-clen-text">
                <b style={{ color: h.barva }}>{h.postava || h.jmeno}</b>
                {h.postava && <span>{h.jmeno}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="km-pozn">Hráči mají stále stejný osobní odkaz. Když se družina přesune, telefon se sám přepne na nové dobrodružství.</p>
    </section>
  );
}
