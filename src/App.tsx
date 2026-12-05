import Domu from './pages/Domu';
import Tv from './pages/Tv';
import Ovladac from './pages/Ovladac';
import MapovyEditor from './pages/MapovyEditor';
import Knihovna from './pages/Knihovna';
import Bestiar from './pages/Bestiar';
import Hrac from './pages/Hrac';
import Generator from './pages/Generator';
import Nastenka from './pages/Nastenka';

/** Jednoduchý router podle cesty: /, /tv/:id, /ovladac/:id, /mapa/:id[/:mapaId], /knihovna/:id, /bestiar/:id, /hrac/:id?k=…, /generator/:id, /nastenka/:id */
export default function App() {
  const casti = location.pathname.split('/').filter(Boolean);
  if (casti[0] === 'tv' && casti[1]) return <Tv id={casti[1]} />;
  if (casti[0] === 'ovladac' && casti[1]) return <Ovladac id={casti[1]} />;
  if (casti[0] === 'mapa' && casti[1]) return <MapovyEditor id={casti[1]} mapaId={casti[2] ? Number(casti[2]) : null} />;
  if (casti[0] === 'knihovna' && casti[1]) return <Knihovna id={casti[1]} />;
  if (casti[0] === 'bestiar' && casti[1]) return <Bestiar id={casti[1]} />;
  if (casti[0] === 'hrac' && casti[1]) return <Hrac id={casti[1]} />;
  if (casti[0] === 'generator' && casti[1]) return <Generator id={casti[1]} />;
  if (casti[0] === 'nastenka' && casti[1]) return <Nastenka id={casti[1]} />;
  return <Domu />;
}
