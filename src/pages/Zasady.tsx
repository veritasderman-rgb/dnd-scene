import { useEffect } from 'react';
import '../spolecne/ucet.css';

/** Zásady zpracování osobních údajů – krátce a po lopatě. */
export default function Zasady() {
  useEffect(() => {
    document.title = 'Zásady zpracování údajů · DnD scéna';
  }, []);
  return (
    <div className="uc-stranka">
      <header className="uc-lista">
        <a href="/" className="uc-domu">
          <span aria-hidden>✦</span> DnD scéna
        </a>
        <nav aria-label="Odkazy">
          <a href="/ucet">Účet</a>
        </nav>
      </header>
      <main className="uc-obsah">
        <h1>Zásady zpracování údajů</h1>
        <section className="uc-panel uc-zasady">
          <p>
            DnD scénu provozuje <b>provozovatel webu (Josef Pavlovic)</b>. Tady je stručně a bez kliček, co o vás aplikace ukládá a proč.
          </p>
          <h2>Co ukládáme</h2>
          <ul>
            <li>E-mail a jméno (přezdívku), které zadáte při registraci.</li>
            <li>Heslo jen jako jednosměrný otisk (scrypt) – samotné heslo nikdo nevidí, ani provozovatel.</li>
            <li>Vaše dobrodružství, kampaně a nahrané soubory (obrázky, mapy, zvuky) a údaje hráčů, které do nich sami zadáte (jména, postavy, případně e-maily pro pozvánky).</li>
            <li>Přihlášená zařízení: kdy jste se přihlásili a z jakého prohlížeče, aby šlo zařízení odhlásit.</li>
            <li>Technický záznam pokusů o přihlášení a odeslání e-mailů (s IP adresou) nejvýš na 24 hodin – kvůli ochraně před zneužitím.</li>
          </ul>
          <h2>Proč</h2>
          <ul>
            <li>Abyste se mohli přihlásit a viděli jen svá dobrodružství.</li>
            <li>Abychom vám mohli poslat přihlašovací odkaz, obnovu hesla nebo pozvánku od jiného Pána jeskyně.</li>
          </ul>
          <p>Údaje neprodáváme, nepoužíváme k reklamě a nesdílíme s nikým kromě služeb, na kterých aplikace běží (hosting Vercel a databáze s úložištěm Neon, obojí v EU; e-maily rozesílá služba Resend).</p>
          <h2>Cookies</h2>
          <p>Jediná cookie slouží k přihlášení (platí 60 dní). Bez ní se přihlásit nedá; reklamní ani sledovací cookies nepoužíváme.</p>
          <h2>Smazání</h2>
          <p>
            Účet i se všemi svými dobrodružstvími a soubory smažete sami v nastavení <a className="odkaz" href="/ucet">účtu</a> (tlačítko „Smazat účet“). S dotazy se obraťte na provozovatele webu (Josef Pavlovic).
          </p>
        </section>
      </main>
    </div>
  );
}
