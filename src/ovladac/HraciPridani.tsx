import { useRef, useState } from 'react';
import { api } from '../api';
import type { Ucastnik } from '../types';
import { sloucitStav } from '../types';
import Tip from '../spolecne/Tip';
import type { Ctx } from './Komponenty';
import { PoleZetonu } from './ZetonPostavy';

export const BARVY_HRACU = ['#e63946', '#f4a261', '#e9c46a', '#2a9d8f', '#4cc9f0', '#3b82f6', '#9b5de5', '#f15bb5'];
export const JE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function dalsiBarva(hraci: { barva: string }[]) {
  return BARVY_HRACU.find((b) => !hraci.some((h) => h.barva.toLowerCase() === b)) ?? BARVY_HRACU[hraci.length % BARVY_HRACU.length];
}

export const HLASKA_TELEFONY_ZAPNUTY = 'Hráčské telefony jsou zapnuté – hráči po otevření svého odkazu uvidí mapu a svou postavu. Vypneš to přepínačem nahoře.';

/**
 * Po přidání PRVNÍHO hráče do dobrodružství zapne hráčské telefony, pokud je PJ nikdy sám nepřepnul (`nastavenoRucne`).
 * Jednorázově ukáže hlášku. Kdo je ručně vypnul, tomu je přidání dalšího hráče nezapne.
 */
export function zapnoutTelefonyPoPrvnimHraci(c: Ctx, hracuPredPridanim: number): boolean {
  if (hracuPredPridanim > 0) return false;
  const n = sloucitStav(c.stav).hraci;
  if (n.nastavenoRucne || n.zapnuto) return false;
  c.zmenit({ hraci: { ...n, zapnuto: true } });
  c.info(HLASKA_TELEFONY_ZAPNUTY, 8000);
  return true;
}

export interface RadekHrace {
  jmeno: string;
  postava: string;
  email: string;
  /** proč se řádek nepřidá (prázdné = bude přidán) */
  problem: string;
}

/**
 * Rozebere vložený seznam: jeden hráč na řádek, pole oddělená středníkem, tabulátorem nebo čárkou
 * (např. „Petr; Turgen; petr@example.cz“). Pole s @ je e-mail, zbytek je jméno a postava v tomto pořadí.
 */
export function rozebratHrace(text: string, existujici: { jmeno: string; email: string }[]): RadekHrace[] {
  const videnyEmail = new Set(existujici.map((h) => h.email.trim().toLowerCase()).filter(Boolean));
  const radky: RadekHrace[] = [];
  for (const surovy of text.split(/\r?\n/)) {
    const r = surovy.trim();
    if (!r) continue;
    let pole: string[];
    if (r.includes(';')) pole = r.split(';');
    else if (r.includes('\t')) pole = r.split('\t');
    else if (r.includes(',')) pole = r.split(',');
    else if (r.includes('@')) pole = r.split(/\s+/).length > 1 ? [r.split(/\s+/)[0], r.split(/\s+/).slice(1, -1).join(' '), r.split(/\s+/).slice(-1)[0]] : [r];
    else pole = [r];
    pole = pole.map((x) => x.trim()).filter((x, i, a) => x !== '' || i < a.length - 1);
    const emailPole = pole.find((x) => x.includes('@')) ?? (pole.length >= 3 ? pole[2] : '');
    const zbytek = pole.filter((x, i) => x !== '' && (x.includes('@') ? false : !(pole.length >= 3 && i === 2 && x === emailPole)));
    const jmeno = (zbytek[0] ?? '').slice(0, 80);
    const postava = (zbytek[1] ?? '').slice(0, 80);
    const email = emailPole.slice(0, 200);
    let problem = '';
    if (!jmeno) problem = 'chybí jméno';
    else if (email && !JE_EMAIL.test(email)) problem = 'neplatný e-mail';
    else if (email && videnyEmail.has(email.toLowerCase())) problem = 'tento e-mail už mezi hráči je';
    if (!problem && email) videnyEmail.add(email.toLowerCase());
    radky.push({ jmeno, postava, email, problem });
  }
  return radky;
}

/** Rychlé přidání jednoho hráče a hromadné vložení seznamu. */
export default function HraciPridani({ c, hraci, onPridano }: { c: Ctx; hraci: Ucastnik[]; onPridano: () => Promise<void> | void }) {
  const [jmeno, setJmeno] = useState('');
  const [postava, setPostava] = useState('');
  const [email, setEmail] = useState('');
  const [barva, setBarva] = useState('');
  const [zeton, setZeton] = useState<string | null>(null);
  const [portret, setPortret] = useState<string | null>(null);
  const [pracuje, setPracuje] = useState(false);
  const [hromadne, setHromadne] = useState(false);
  const [text, setText] = useState('');
  const [postup, setPostup] = useState<string | null>(null);
  const jmenoPole = useRef<HTMLInputElement>(null);

  const barvaVychozi = barva || dalsiBarva(hraci);
  const platnyEmail = !email.trim() || JE_EMAIL.test(email.trim());

  const pridat = async () => {
    if (!jmeno.trim() || !platnyEmail) return;
    setPracuje(true);
    try {
      await api.ulozitHrace(c.id, { jmeno: jmeno.trim(), postava: postava.trim(), email: email.trim(), barva: barvaVychozi, zeton, portret });
      c.info(`Přidán hráč: ${jmeno.trim()}`);
      zapnoutTelefonyPoPrvnimHraci(c, hraci.length);
      setJmeno('');
      setPostava('');
      setEmail('');
      setBarva('');
      setZeton(null);
      setPortret(null);
      c.obnovit();
      await onPridano();
      jmenoPole.current?.focus();
    } catch (e) {
      c.chyba('Nepodařilo se přidat hráče', e);
    }
    setPracuje(false);
  };

  const radky = hromadne ? rozebratHrace(text, hraci) : [];
  const platne = radky.filter((r) => !r.problem);

  const pridatVsechny = async () => {
    if (!platne.length) return;
    setPracuje(true);
    const pouzite = [...hraci];
    let ok = 0;
    for (let i = 0; i < platne.length; i++) {
      const r = platne[i];
      setPostup(`Přidávám ${i + 1} / ${platne.length}…`);
      try {
        const b = dalsiBarva(pouzite);
        await api.ulozitHrace(c.id, { jmeno: r.jmeno, postava: r.postava, email: r.email, barva: b });
        pouzite.push({ barva: b } as Ucastnik);
        ok++;
        if (ok === 1) zapnoutTelefonyPoPrvnimHraci(c, hraci.length);
      } catch (e) {
        c.chyba(`Nepodařilo se přidat hráče ${r.jmeno}`, e);
        break;
      }
    }
    setPostup(null);
    setPracuje(false);
    if (ok) {
      c.info(ok === 1 ? 'Přidán 1 hráč' : `Přidáno hráčů: ${ok}`);
      c.obnovit();
      await onPridano();
      if (ok === platne.length) {
        setText('');
        setHromadne(false);
      }
    }
  };

  return (
    <section className="hr-pridani" aria-label="Přidat hráče">
      <div className="ov-podnadpis ov-tipbox">
        Přidat hráče
        <Tip nadpis="Přidání hráčů">
          Zadej jméno hráče, jeho postavu a případně e-mail. Každý hráč dostane vlastní osobní odkaz, přes který na telefonu hýbe jen svou postavou. E-mail je nepovinný (bez něj jen nepošleš pozvánku, odkaz můžeš předat jinak). Žeton postavy si vytvoříš z obrázku tady, nebo později u hráče.
        </Tip>
      </div>
      <form
        className="hr-rychle"
        onSubmit={(e) => {
          e.preventDefault();
          void pridat();
        }}
      >
        <label className="hr-rychle-pole">
          <span>Jméno hráče (kdo hraje)</span>
          <input ref={jmenoPole} type="text" value={jmeno} maxLength={80} onChange={(e) => setJmeno(e.target.value)} placeholder="např. Honza" autoComplete="off" />
        </label>
        <label className="hr-rychle-pole">
          <span>Postava</span>
          <input type="text" value={postava} maxLength={80} onChange={(e) => setPostava(e.target.value)} placeholder="např. Turgen" autoComplete="off" />
        </label>
        <label className="hr-rychle-pole siroke">
          <span>
            E-mail <em>nepovinné, jen pro rozeslání odkazu</em>
          </span>
          <input type="email" inputMode="email" autoComplete="off" autoCapitalize="off" value={email} maxLength={200} onChange={(e) => setEmail(e.target.value)} placeholder="hrac@example.cz" aria-invalid={!platnyEmail} />
        </label>
        <div className="hr-rychle-pole siroke">
          <span>Barva</span>
          <div className="hr-barvy mala" role="radiogroup" aria-label="Barva hráče">
            {BARVY_HRACU.map((b) => (
              <button key={b} type="button" role="radio" aria-checked={barvaVychozi.toLowerCase() === b} aria-label={`Barva ${b}`} className={barvaVychozi.toLowerCase() === b ? 'aktivni' : ''} style={{ background: b }} onClick={() => setBarva(b)} />
            ))}
          </div>
        </div>
        <div className="hr-rychle-pole siroke">
          <PoleZetonu c={c} jmeno={jmeno} postava={postava} barva={barvaVychozi} zeton={zeton} portret={portret} onZmena={(v) => { setZeton(v.zeton); setPortret(v.portret); }} />
        </div>
        <button type="submit" className="ov-tl zlate" disabled={pracuje || !jmeno.trim() || !platnyEmail}>
          ＋ Přidat
        </button>
      </form>
      {!platnyEmail && <small className="hr-chyba">Neplatný e-mail. Zkontroluj zavináč a doménu.</small>}

      <button type="button" className={`ov-tl siroke ${hromadne ? 'aktivni' : ''}`} aria-expanded={hromadne} onClick={() => setHromadne(!hromadne)}>
        Přidat více hráčů najednou
      </button>
      {hromadne && (
        <div className="hr-hromadne">
          <label className="ov-pole">
            <span>
              Jeden hráč na řádek
              <Tip nadpis="Formát řádků">
                Jméno; postava; e-mail. Pole můžeš oddělit středníkem, čárkou nebo tabulátorem (jde vložit i z tabulky). Postava a e-mail jsou volitelné.
              </Tip>
            </span>
            <textarea
              rows={5}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'Petr; Turgen; petr@example.cz\nJana; Niri; jana@example.cz\nHonza; Zek'}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
            />
          </label>
          {radky.length > 0 && (
            <ul className="hr-nahled" aria-label="Náhled vložených hráčů">
              {radky.map((r, i) => (
                <li key={i} className={r.problem ? 'chyba' : ''}>
                  <span aria-hidden="true">{r.problem ? '✕' : '✓'}</span>
                  <b>{r.jmeno || '(bez jména)'}</b>
                  <span>{r.postava || 'bez postavy'}</span>
                  <small>{r.email || 'bez e-mailu'}</small>
                  {r.problem && <em>{r.problem}, řádek se přeskočí</em>}
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="ov-tl zlate siroke" disabled={pracuje || !platne.length} onClick={pridatVsechny}>
            {postup ?? (platne.length ? `Přidat ${platne.length} ${platne.length === 1 ? 'hráče' : platne.length < 5 ? 'hráče' : 'hráčů'}` : 'Vlož aspoň jeden řádek')}
          </button>
        </div>
      )}
    </section>
  );
}
