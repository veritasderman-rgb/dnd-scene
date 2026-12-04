/** Jednoduché tahové ikony 24×24 (currentColor). */
const CESTY: Record<string, string[]> = {
  vyber: ['M5 3l14 8-6 1.6L10 19z'],
  ruka: ['M8 12V5.5a1.5 1.5 0 0 1 3 0V11', 'M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5', 'M14 10.5V5.5a1.5 1.5 0 0 1 3 0V13', 'M17 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-1.2a6 6 0 0 1-4.6-2.2L4 15.5a1.6 1.6 0 0 1 2.4-2.1L8 15'],
  obdelnik: ['M4 6h2M10 6h4M18 6h2v2M20 12v0M20 16v2h-2M14 18h-4M6 18H4v-2M4 12v0M4 8V6'],
  obdelnikPlny: ['M4 6h16v12H4z'],
  stetec: ['M18.4 2.6a2 2 0 0 1 2.9 2.9L12 14.8 9.2 12z', 'M9 12.6c-2 0-3.6 1.5-3.6 3.5 0 1.6-1 2.6-2.4 2.9 1 1.3 2.8 2 4.6 2a4.3 4.3 0 0 0 4.3-4.3c0-.4 0-.7-.1-1'],
  mnohouhelnik: ['M12 3l8.5 6.2-3.2 10H6.7L3.5 9.2z'],
  oko: ['M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  okoPreskrtnute: ['M3 3l18 18', 'M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4', 'M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6', 'M9.9 9.9a3 3 0 0 0 4.2 4.2'],
  mrizka: ['M3 3h18v18H3z', 'M3 9h18M3 15h18M9 3v18M15 3v18'],
  kalibrace: ['M3 3h7v7H3z', 'M14 14h7v7h-7z', 'M10 6.5h7.5V14', 'M14 17.5H6.5V10'],
  tv: ['M3 5h18v12H3z', 'M8 21h8M12 17v4'],
  zpet: ['M9 14L4 9l5-5', 'M4 9h10.5a5.5 5.5 0 0 1 0 11H11'],
  prizpusobit: ['M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'],
  plus: ['M12 5v14M5 12h14'],
  minus: ['M5 12h14'],
  nahrat: ['M12 15V3', 'M7 8l5-5 5 5', 'M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4'],
  youtube: ['M2.5 7.2c.2-1.6 1.4-2.8 3-2.9C7.7 4.1 9.8 4 12 4s4.3.1 6.5.3c1.6.1 2.8 1.3 3 2.9.3 1.6.4 3.2.4 4.8s-.1 3.2-.4 4.8c-.2 1.6-1.4 2.8-3 2.9-2.2.2-4.3.3-6.5.3s-4.3-.1-6.5-.3c-1.6-.1-2.8-1.3-3-2.9C2.2 15.2 2 13.6 2 12s.1-3.2.5-4.8z', 'M10 9l5 3-5 3z'],
  odkaz: ['M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7', 'M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'],
  kniha: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z', 'M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5'],
  kopie: ['M9 9h11v11H9z', 'M5 15H4V4h11v1'],
  kos: ['M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6M14 11v6'],
  tuzka: ['M17 3l4 4L8 20H4v-4z'],
  napoveda: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3', 'M12 17h.01'],
  blesk: ['M13 2L3 14h9l-1 8 10-12h-9z'],
  otres: ['M2 12h3l2-6 3 12 3-9 2 5 2-2h5'],
  vybuch: ['M12 2l2.2 5.2L19 5l-2 5 5 2-5 2 2 5-4.8-2.2L12 22l-2.2-5.2L5 19l2-5-5-2 5-2-2-5 4.8 2.2z'],
  lebka: ['M12 2a8 8 0 0 0-8 8c0 2.7 1.3 4.6 3 5.8V19a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3.2c1.7-1.2 3-3.1 3-5.8a8 8 0 0 0-8-8z', 'M9 11.5a1.2 1.2 0 1 0 0 .1M15 11.5a1.2 1.2 0 1 0 0 .1', 'M10 20v-2M14 20v-2'],
  srdce: ['M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8z'],
  ovladac: ['M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z', 'M11 18h2'],
  zamerit: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'M12 2v4M12 18v4M2 12h4M18 12h4'],
  mapa: ['M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z', 'M9 4v14M15 6v14'],
  zeton: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
  zavrit: ['M18 6L6 18M6 6l12 12'],
  hledat: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.3-4.3'],
  mlha: ['M4 14h11a4 4 0 1 0-3.6-5.8A3.5 3.5 0 0 0 4 10.5', 'M3 18h14M7 22h10'],
  scena: ['M3 5h18v14H3z', 'M3 15l5-5 4 4 3-3 6 6'],
  pravitko: ['M3 17L17 3l4 4L7 21z', 'M7 13l2 2M10 10l2 2M13 7l2 2'],
};

export function Ikona({ jmeno, velikost = 18, plna }: { jmeno: string; velikost?: number; plna?: boolean }) {
  const cesty = CESTY[jmeno] ?? [];
  return (
    <svg
      className="ikona"
      width={velikost}
      height={velikost}
      viewBox="0 0 24 24"
      fill={plna ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {cesty.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}
