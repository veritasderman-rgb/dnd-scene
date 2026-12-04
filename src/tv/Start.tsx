import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { odkazOvladac } from '../api';

interface Props {
  id: string;
  nazev: string;
  pripravuji: boolean;
  onSpustit: () => void;
  onCelaObrazovka: () => void;
}

export default function Start({ id, nazev, pripravuji, onSpustit, onCelaObrazovka }: Props) {
  const [qr, setQr] = useState('');

  useEffect(() => {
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
      .catch(() => {});
    return () => {
      zruseno = true;
    };
  }, [id]);

  return (
    <div className="tv-start">
      <div className="tv-start-rez" />
      <div className="tv-start-jiskry" aria-hidden>
        {Array.from({ length: 18 }).map((_, i) => (
          <i key={i} style={{ ['--i' as string]: i }} />
        ))}
      </div>
      <div className="tv-start-obsah">
        <div className="tv-start-hlavni">
          <div className="tv-start-pretitul">Dungeon Master</div>
          <h1 className="tv-start-nazev">{nazev || 'Naše družina'}</h1>
          <div className="tv-start-orn">
            <span />
            <b />
            <span />
          </div>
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
          <p className="tv-start-napoveda slabe">Po spuštění stiskni F pro celou obrazovku.</p>
        </div>
        <div className="tv-start-qr">
          <div className="tv-start-qr-ram">{qr ? <img src={qr} alt="QR kód ovladače" /> : <div className="tv-start-qr-prazdny" />}</div>
          <div className="tv-start-qr-popis">Naskenuj iPhonem pro ovladač</div>
        </div>
      </div>
    </div>
  );
}
