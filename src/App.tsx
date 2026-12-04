import Domu from './pages/Domu';
import Tv from './pages/Tv';
import Ovladac from './pages/Ovladac';

/** Jednoduchý router podle cesty: /, /tv/:id, /ovladac/:id */
export default function App() {
  const casti = location.pathname.split('/').filter(Boolean);
  if (casti[0] === 'tv' && casti[1]) return <Tv id={casti[1]} />;
  if (casti[0] === 'ovladac' && casti[1]) return <Ovladac id={casti[1]} />;
  return <Domu />;
}
