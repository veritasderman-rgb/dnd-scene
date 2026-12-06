import type { ReactNode } from 'react';

/** Vlastní sada čárových ikon (24×24, tah currentColor). Nahrazuje emoji v ovládacích prvcích. */
const CESTY = {
  ovladac: (
    <>
      <path d="M4 7h7M16.2 7H20M4 12h2M11.2 12H20M4 17h9M18.2 17H20" />
      <circle cx="13.6" cy="7" r="2.2" />
      <circle cx="8.8" cy="12" r="2.2" />
      <circle cx="16" cy="17" r="2.2" />
    </>
  ),
  boj: (
    <>
      <path d="M20 4L9 15M7 12l5 5M9 15l-4 4" />
      <path d="M4 4l11 11M17 12l-5 5M15 15l4 4" />
    </>
  ),
  mapy: (
    <>
      <path d="M3 6.5L9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z" />
      <path d="M9 4v13.5M15 6.5V20" />
    </>
  ),
  knihovna: (
    <>
      <rect x="3.5" y="4" width="4.5" height="16" rx="1" />
      <path d="M3.5 8H8M3.5 16H8" />
      <rect x="9.5" y="4" width="4.5" height="16" rx="1" />
      <path d="M16.2 6.2l3.6-1 3 13.4-3.6 1z" />
    </>
  ),
  bestiar: (
    <>
      <path d="M6.5 3c-.8 3 .2 5.2 2 6.2M17.5 3c.8 3-.2 5.2-2 6.2" />
      <path d="M8.5 9h7c1.7 0 3 1.2 3 2.8L17 18c-.6 1.8-1.8 3-5 3s-4.4-1.2-5-3l-1.5-6.2C5.5 10.2 6.8 9 8.5 9z" />
      <path d="M8.8 12.5l2.2.9M15.2 12.5L13 13.4M10.5 17.5h.01M13.5 17.5h.01" />
    </>
  ),
  generator: (
    <>
      <path d="M5 9V4h3v2h2V4h4v2h2V4h3v5" />
      <path d="M5 9h14M6.5 9v12M17.5 9v12M4 21h16" />
      <path d="M10 21v-4a2 2 0 0 1 4 0v4M12 12.5v1" />
    </>
  ),
  nastenka: <path d="M9 3h6M10 3l-.5 6L6.5 12h11L14.5 9 14 3M12 12v9" />,
  tv: (
    <>
      <rect x="3" y="5" width="18" height="12" rx="2" />
      <path d="M8 21h8M12 17v4" />
    </>
  ),
  kabel: (
    <>
      <rect x="2" y="4" width="13" height="9" rx="1.5" />
      <path d="M8.5 13v4M5.5 17h6" />
      <path d="M15 8.5h2.5a2 2 0 0 1 2 2V14" />
      <path d="M17 14h5v2.5l-1 1.5h-3l-1-1.5z" />
      <path d="M19.5 18v3" />
    </>
  ),
  navod: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" />
    </>
  ),
  sceny: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M6 17l4-4.5 3 3 2-2 3 3.5" />
      <circle cx="9" cy="9.5" r="1.3" />
    </>
  ),
  hudba: (
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </>
  ),
  efekty: <path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" />,
  scenar: (
    <>
      <path d="M18 17V5.5A1.5 1.5 0 0 0 16.5 4H8a2 2 0 0 0-2 2v11" />
      <path d="M5 17h13v1.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z" />
      <path d="M9.5 8h5M9.5 11.5h5" />
    </>
  ),
  dalsi: (
    <>
      <circle cx="5" cy="12" r="1.4" fill="currentColor" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <circle cx="19" cy="12" r="1.4" fill="currentColor" />
    </>
  ),
  kostka: (
    <>
      <path d="M12 2.5l8.5 5v9l-8.5 5-8.5-5v-9z" />
      <path d="M12 7l4.5 8h-9z" />
      <path d="M12 2.5V7M20.5 7.5L16.5 15M3.5 7.5L7.5 15M7.5 15l4.5 6.5M16.5 15L12 21.5" />
    </>
  ),
  blesk: <path d="M13 2L4.5 13.5H11L10 22l9-12h-6.5z" />,
  otres: (
    <>
      <path d="M2.5 12h5l2.5 4 3-8 2.5 5 1-1h5" />
      <path d="M5 20h4M13 20h6M7 6v2M12 3.5v2.5M17 6v2" />
    </>
  ),
  tma: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />,
  zasah: (
    <>
      <path d="M12 3c3.5 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-11z" />
      <path d="M9.5 15a2.5 2.5 0 0 0 2 2.5" />
    </>
  ),
  vybuch: <path d="M12 2l1.99 5.2L19.07 4.93 16.8 10.01 22 12l-5.2 1.99 2.27 5.08-5.08-2.27L12 22l-1.99-5.2-5.08 2.27 2.27-5.08L2 12l5.2-1.99-2.27-5.08 5.08 2.27z" />,
  kouzlo: (
    <>
      <path d="M3.5 20.5L14 10M12.5 8.5l3 3" />
      <path d="M18 2.5l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM6 3.5v3M4.5 5h3M20 14v3M18.5 15.5h3" />
    </>
  ),
  leceni: (
    <>
      <path d="M12 20.5s-8-4.8-8-11a4.5 4.5 0 0 1 8-2.8 4.5 4.5 0 0 1 8 2.8c0 6.2-8 11-8 11z" />
      <path d="M12 9.5v5M9.5 12h5" />
    </>
  ),
  hledat: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </>
  ),
  upravit: <path d="M4 20l1-4L16.5 4.5a2 2 0 0 1 3 3L8 19zM14.5 6.5l3 3" />,
  zvuk: (
    <>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" />
      <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" />
    </>
  ),
  hraci: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M15.5 13.7a4.5 4.5 0 0 1 5.5 4.8" />
    </>
  ),
  skryt: (
    <>
      <path d="M2 12s3.5-7 10-7c1.8 0 3.4.5 4.8 1.2M22 12s-3.5 7-10 7c-1.8 0-3.4-.5-4.8-1.2" />
      <circle cx="12" cy="12" r="3" />
      <path d="M4 4l16 16" />
    </>
  ),
  oko: (
    <>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  lebka: (
    <>
      <path d="M12 3c-4.4 0-8 3.2-8 7.5 0 2.6 1.3 4.5 3 5.7V20h10v-3.8c1.7-1.2 3-3.1 3-5.7C20 6.2 16.4 3 12 3z" />
      <circle cx="9" cy="11" r="1.6" />
      <circle cx="15" cy="11" r="1.6" />
      <path d="M12 14l-1 2h2zM10.5 17.5V20M13.5 17.5V20" />
    </>
  ),
  svetlo: <path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-3 2-4.5 4.5-5 7-.7-.7-1-1.7-1-3-1.6 1.5-2 3.5-2 6a6 6 0 0 0 6 6z" />,
  zvonek: <path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" />,
  pauza: <path d="M8 5v14M16 5v14" />,
  prehrat: <path d="M7 4.5v15l12-7.5z" />,
  pridat: <path d="M12 5v14M5 12h14" />,
  zavrit: <path d="M6 6l12 12M18 6L6 18" />,
} satisfies Record<string, ReactNode>;

export type NazevIkony = keyof typeof CESTY;

export const NAZVY_IKON = Object.keys(CESTY) as NazevIkony[];

/** Je daný řetězec názvem naší ikony? (pro bezpečný návrat k uloženému emoji) */
export function jeIkona(s: string | undefined | null): s is NazevIkony {
  return !!s && Object.prototype.hasOwnProperty.call(CESTY, s);
}

/** Ikona podle názvu, jinak uložený znak (emoji) beze změny – pro uživatelská data, která naše ikony neznají. */
export function Znak({ z, velikost = 18 }: { z: string; velikost?: number }) {
  return jeIkona(z) ? <Ikona nazev={z} velikost={velikost} /> : <>{z}</>;
}

export default function Ikona({ nazev, velikost = 18, className, tah = 1.7 }: { nazev: NazevIkony; velikost?: number; className?: string; tah?: number }) {
  return (
    <svg
      className={className ? `ikv ${className}` : 'ikv'}
      width={velikost}
      height={velikost}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={tah}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ flex: 'none', verticalAlign: '-0.2em' }}
    >
      {CESTY[nazev]}
    </svg>
  );
}
