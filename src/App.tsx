import { lazy, Suspense } from 'react';
import Domu from './pages/Domu';

// Stránky se načítají až když jsou potřeba – TV, hráč i ovladač tak startují rychleji.
const Tv = lazy(() => import('./pages/Tv'));
const Ovladac = lazy(() => import('./pages/Ovladac'));
const MapovyEditor = lazy(() => import('./pages/MapovyEditor'));
const Knihovna = lazy(() => import('./pages/Knihovna'));
const Bestiar = lazy(() => import('./pages/Bestiar'));
const Hrac = lazy(() => import('./pages/Hrac'));
const Generator = lazy(() => import('./pages/Generator'));
const Nastenka = lazy(() => import('./pages/Nastenka'));
const Navod = lazy(() => import('./pages/Navod'));
const Kampan = lazy(() => import('./pages/Kampan'));
const SidloDruziny = lazy(() => import('./pages/Sidlo'));
const Boj = lazy(() => import('./pages/Boj'));
const Ucet = lazy(() => import('./pages/Ucet'));
const Zasady = lazy(() => import('./pages/Zasady'));
const Sprava = lazy(() => import('./pages/Sprava'));

function Nacitani() {
  return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--zlato)', fontSize: 28 }}>✦</div>;
}

/** Jednoduchý router podle cesty: /, /navod, /tv/:id, /ovladac/:id, /mapa/:id[/:mapaId], /knihovna/:id, /bestiar/:id, /hrac/:id?k=…, /generator/:id, /nastenka/:id, /kampan/:id, /sidlo/:kampan, /boj/:id, /ucet, /zasady, /sprava */
export default function App() {
  const casti = location.pathname.split('/').filter(Boolean);
  let stranka: React.ReactNode = null;
  if (casti[0] === 'tv' && casti[1]) stranka = <Tv id={casti[1]} />;
  else if (casti[0] === 'ovladac' && casti[1]) stranka = <Ovladac id={casti[1]} />;
  else if (casti[0] === 'mapa' && casti[1]) stranka = <MapovyEditor id={casti[1]} mapaId={casti[2] ? Number(casti[2]) : null} />;
  else if (casti[0] === 'knihovna' && casti[1]) stranka = <Knihovna id={casti[1]} />;
  else if (casti[0] === 'bestiar' && casti[1]) stranka = <Bestiar id={casti[1]} />;
  else if (casti[0] === 'hrac' && casti[1]) stranka = <Hrac id={casti[1]} />;
  else if (casti[0] === 'generator' && casti[1]) stranka = <Generator id={casti[1]} />;
  else if (casti[0] === 'nastenka' && casti[1]) stranka = <Nastenka id={casti[1]} />;
  else if (casti[0] === 'navod') stranka = <Navod />;
  else if (casti[0] === 'kampan' && casti[1]) stranka = <Kampan id={casti[1]} />;
  else if (casti[0] === 'sidlo' && casti[1]) stranka = <SidloDruziny id={casti[1]} />;
  else if (casti[0] === 'boj' && casti[1]) stranka = <Boj id={casti[1]} />;
  else if (casti[0] === 'ucet') stranka = <Ucet />;
  else if (casti[0] === 'zasady') stranka = <Zasady />;
  else if (casti[0] === 'sprava') stranka = <Sprava />;
  if (!stranka) return <Domu />;
  return <Suspense fallback={<Nacitani />}>{stranka}</Suspense>;
}
