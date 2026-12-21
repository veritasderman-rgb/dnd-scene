import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { odkazOvladac } from '../api';

interface Props {
  id: string;
  nazev: string;
  pripravuji: boolean;
  /** TV na kabelu (HDMI): kliknutí kamkoli zapne celou obrazovku i zvuk, místo návodu na Chromecast pokyny pro kabel */
  hdmi?: boolean;
  /** vlastník je host: telefon se k ovladači bez účtu nepřihlásí, QR proto nenabízíme */
  host?: boolean;
  onSpustit: () => void;
  onCelaObrazovka: () => void;
}

export default function Start({ id, nazev, pripravuji, hdmi = false, host = false, onSpustit, onCelaObrazovka }: Props) {
  const [qr, setQr] = useState('');

  useEffect(() => {
    if (host) return;
    let zruseno = false;
    QRCode.toDataURL(odkazOvladac(id), {
      margin: 1,
      width: 420,
      errorCorrectionLevel: 'M',
      color: { dark: '#17130f', light: '#f3e8cf' },
    })
      .then((u) => {
        if (!zruseno) setQr(u);
      })
      .catch((err) => console.warn('QR kód se nepodařilo vytvořit', err));
    return () => {
      zruseno = true;
    };
  }, [id, host]);

  return (
    <div className={`tv-start ${hdmi ? 'hdmi' : ''}`} onClick={hdmi ? onSpustit : undefined}>
      <div className="tv-start-rez" />
      <div className="tv-start-jiskry" aria-hidden>
        {Array.from({ length: 18 }).map((_, i) => (
          <i key={i} style={{ ['--i' as string]: i }} />
        ))}
      </div>
      <div className="tv-start-obsah">
        <div className="tv-start-hlavni">
          <div className="tv-start-pretitul">Pán jeskyně</div>
          <h1 className="tv-start-nazev">{nazev || 'Naše družina'}</h1>
          <div className="tv-start-orn">
            <span />
            <b />
            <span />
          </div>
          {hdmi ? (
            <>
              <div className="tv-start-tlacitka">
                {/* kliknutí probublá na celou obrazovku startu (onClick výš) */}
                <button className="tv-start-hlavni-tl" disabled={pripravuji}>
                  {pripravuji ? 'Připravuji…' : 'Klikni pro celou obrazovku a zvuk'}
                </button>
              </div>
              <p className="tv-start-napoveda">Kliknout můžeš kamkoli na tuhle obrazovku. Ovládáš z druhého okna nebo z telefonu.</p>
              <p className="tv-start-napoveda slabe">
                <b>F</b> = celá obrazovka · <b>Esc</b> = zpět do okna · zvuk nastav v systému na výstup do televize
              </p>
            </>
          ) : (
            <>
              <div className="tv-start-tlacitka">
                <button className="tv-start-hlavni-tl" onClick={onSpustit} disabled={pripravuji}>
                  {pripravuji ? 'Připravuji…' : 'Spustit scénu'}
                </button>
                <button className="tv-start-druhe-tl" onClick={onCelaObrazovka}>
                  Celá obrazovka
                </button>
              </div>
              <p className="tv-start-napoveda">
                V Chromu na počítači: <b>⋮ → Odeslat…</b> → vyber Chromecast → <b>Zdroje: Odeslat kartu.</b>
              </p>
              <p className="tv-start-napoveda slabe">Po spuštění stiskni F pro celou obrazovku. S kabelem HDMI použij v ovladači „TV na kabelu (druhý monitor)“.</p>
            </>
          )}
        </div>
        {host ? (
          <div className="tv-start-qr host">
            <div className="tv-start-qr-popis">Ovladač na mobilu funguje po vytvoření účtu</div>
          </div>
        ) : (
          <div className="tv-start-qr">
            <div className="tv-start-qr-ram">{qr ? <img src={qr} alt="QR kód ovladače" /> : <div className="tv-start-qr-prazdny" />}</div>
            <div className="tv-start-qr-popis">{hdmi ? 'Ovladač v telefonu' : 'Naskenuj telefonem – otevře se ovladač'}</div>
          </div>
        )}
      </div>
    </div>
  );
}
