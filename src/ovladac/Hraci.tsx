import { useCallback, useEffect, useState } from 'react';
import { api, ChybaApi } from '../api';
import type { Ucastnik } from '../types';
import { sloucitStav } from '../types';
import { Prepinac, Sheet } from './Komponenty';
import type { Ctx } from './Komponenty';
import { predstavitDruzinu, ProfilEditor, usePredstaveni, zrusitPredstaveni } from './Vizitky';
import type { ProfilHrace } from './Vizitky';
import ZpravyHracum from './ZpravyHracum';

export const BARVY_HRACU = ['#e63946', '#f4a261', '#e9c46a', '#2a9d8f', '#4cc9f0', '#3b82f6', '#9b5de5', '#f15bb5'];

export async function zkopirovatText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.position = 'fixed';
      t.style.opacity = '0';
      document.body.appendChild(t);
      t.select();
      t.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

function datumPozvani(iso: string | null) {
  if (!iso) return 'nepozváno';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'pozváno';
  return `pozváno ${d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' })}`;
}

interface Formular {
  id?: number;
  jmeno: string;
  postava: string;
  email: string;
  barva: string;
  profil: ProfilHrace;
}

const PRAZDNY_PROFIL: ProfilHrace = { portret: null, citat: '', popis: '', bonusy: {} };

function dalsiBarva(hraci: Ucastnik[]) {
  return BARVY_HRACU.find((b) => !hraci.some((h) => h.barva.toLowerCase() === b)) ?? BARVY_HRACU[hraci.length % BARVY_HRACU.length];
}

export default function Hraci({ c, onZavrit }: { c: Ctx; onZavrit: () => void }) {
  const [hraci, setHraci] = useState<Ucastnik[] | null>(null);
  const [forma, setForma] = useState<Formular | null>(null);
  const [pracuje, setPracuje] = useState<string | null>(null);
  const [zprava, setZprava] = useState<Ucastnik | null>(null);
  const predstaveni = usePredstaveni();
  const nastaveni = sloucitStav(c.stav).hraci;

  const nacist = useCallback(async () => {
    try {
      setHraci(await api.hraci(c.id));
    } catch (e) {
      c.chyba('Nepodařilo se načíst hráče', e);
      setHraci((h) => h ?? []);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  useEffect(() => {
    nacist();
  }, [nacist]);

  const ulozit = async () => {
    if (!forma || !forma.jmeno.trim()) return;
    setPracuje('uloz');
    try {
      const zaklad = { jmeno: forma.jmeno.trim(), postava: forma.postava.trim(), email: forma.email.trim(), barva: forma.barva };
      if (forma.id != null) await api.upravitHrace(c.id, forma.id, { ...zaklad, ...forma.profil });
      else await api.ulozitHrace(c.id, zaklad);
      setForma(null);
      c.obnovit();
      await nacist();
    } catch (e) {
      c.chyba('Nepodařilo se uložit hráče', e);
    }
    setPracuje(null);
  };

  const smazat = async (h: Ucastnik) => {
    if (!window.confirm(`Opravdu smazat hráče ${h.jmeno}? Jeho odkaz přestane fungovat.`)) return;
    setPracuje(`smaz${h.id}`);
    try {
      await api.smazatHrace(c.id, h.id);
      setForma(null);
      await nacist();
    } catch (e) {
      c.chyba('Nepodařilo se smazat hráče', e);
    }
    setPracuje(null);
  };

  const upravit = (h: Ucastnik) => {
    const v = c.stul.hraci.find((x) => x.id === h.id);
    setForma({
      id: h.id,
      jmeno: h.jmeno,
      postava: h.postava,
      email: h.email,
      barva: h.barva,
      profil: v ? { portret: v.portret ?? null, citat: v.citat ?? '', popis: v.popis ?? '', bonusy: { ...(v.bonusy ?? {}) } } : PRAZDNY_PROFIL,
    });
  };

  const vizitka = (h: Ucastnik) => {
    api.udalost(c.id, { typ: 'vizitka', hracId: h.id }).then(
      () => c.info(`Vizitka na TV: ${h.postava || h.jmeno}`),
      (e) => c.chyba('Nepodařilo se ukázat vizitku na TV', e),
    );
  };

  const predstavit = () => {
    const ids = (hraci ?? []).map((h) => h.id);
    if (!ids.length) return;
    predstavitDruzinu(c, ids);
    c.info(`Představuji družinu (${ids.length}), vizitky po 6 s`);
  };

  const kopirovat = async (h: Ucastnik) => {
    const ok = await zkopirovatText(h.odkaz);
    if (ok) c.info(`Odkaz zkopírován: ${h.jmeno}`);
    else window.prompt('Zkopíruj odkaz ručně', h.odkaz);
  };

  const sdilet = async (h: Ucastnik) => {
    try {
      await navigator.share({ title: `Dobrodružství: ${c.stul.nazev}`, text: `${h.jmeno}, tady je tvůj osobní odkaz do hry:`, url: h.odkaz });
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
      c.chyba('Nepodařilo se sdílet odkaz', e);
    }
  };

  const zpravaPozvanky = (e: unknown, co: string) => c.chyba(e instanceof ChybaApi && e.status === 503 ? `${co}: ${e.message}` : co, e instanceof ChybaApi && e.status === 503 ? undefined : e);

  const pozvat = async (h: Ucastnik) => {
    if (!h.email) return;
    setPracuje(`poz${h.id}`);
    try {
      const r = await api.pozvatHrace(c.id, [h.id]);
      const v = r.vysledky.find((x) => x.id === h.id);
      if (v?.ok) c.info(`Pozvánka odeslána: ${h.email}`);
      else c.chyba(`Nepodařilo se odeslat pozvánku${v?.chyba ? `: ${v.chyba}` : ''}`);
      await nacist();
    } catch (e) {
      zpravaPozvanky(e, 'Nepodařilo se odeslat pozvánku');
    }
    setPracuje(null);
  };

  const rozeslat = async () => {
    const sEmailem = (hraci ?? []).filter((h) => h.email).length;
    if (!sEmailem) return;
    if (!window.confirm(`Poslat pozvánku všem hráčům s e-mailem (${sEmailem})?`)) return;
    setPracuje('vsem');
    try {
      const r = await api.pozvatHrace(c.id);
      const chyb = r.vysledky.filter((v) => !v.ok).length;
      c.info(`Odesláno: ${r.odeslano}${chyb ? `, chyby: ${chyb}` : ''}`);
      await nacist();
    } catch (e) {
      zpravaPozvanky(e, 'Nepodařilo se rozeslat pozvánky');
    }
    setPracuje(null);
  };

  const novyOdkaz = async (h: Ucastnik) => {
    if (!window.confirm(`Vytvořit hráči ${h.jmeno} nový odkaz? Starý odkaz přestane fungovat.`)) return;
    setPracuje(`klic${h.id}`);
    try {
      await api.novyOdkazHrace(c.id, h.id);
      c.info(`Nový odkaz vytvořen: ${h.jmeno}`);
      await nacist();
    } catch (e) {
      c.chyba('Nepodařilo se vytvořit nový odkaz', e);
    }
    setPracuje(null);
  };

  const nastavit = (zmena: Partial<typeof nastaveni>) => c.zmenit({ hraci: { ...nastaveni, ...zmena } });

  const umiSdilet = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const sEmailem = (hraci ?? []).filter((h) => h.email).length;

  return (
    <Sheet nadpis="Hráči" onZavrit={onZavrit} plny siroky>
      <p className="hr-napoveda">Každý hráč dostane vlastní odkaz. V telefonu uvidí mapu, handouty a iniciativu, hází kostkou a hýbe jen svou postavou.</p>

      <div className="hr-nastaveni">
        <Prepinac zapnuto={nastaveni.zapnuto} onZmena={(v) => nastavit({ zapnuto: v })} popisek="Pohled hráčů zapnutý" />
        <Prepinac zapnuto={nastaveni.pohybZetonu} onZmena={(v) => nastavit({ pohybZetonu: v })} popisek="Hráči smí hýbat svými žetony" />
        <Prepinac zapnuto={nastaveni.kostky} onZmena={(v) => nastavit({ kostky: v })} popisek="Hráči smí házet kostkou na TV" />
        <Prepinac zapnuto={Boolean(nastaveni.vlastniHp)} onZmena={(v) => nastavit({ vlastniHp: v })} popisek="Hráči si sami upravují HP své postavy" />
      </div>

      <div className="ov-podnadpis">Družina {hraci ? `(${hraci.length})` : ''}</div>
      {hraci && hraci.length > 0 && (
        <div className="hr-predstavit">
          {predstaveni ? (
            <button type="button" className="ov-tl nebezpecne siroke" style={{ marginTop: 0 }} onClick={zrusitPredstaveni}>
              Zastavit představování ({predstaveni.hotovo}/{predstaveni.celkem})
            </button>
          ) : (
            <button type="button" className="ov-tl siroke" style={{ marginTop: 0 }} onClick={predstavit}>
              🎭 Představit družinu na TV (vizitka každých 6 s)
            </button>
          )}
        </div>
      )}
      {hraci === null && <p className="ov-prazdno">Načítám…</p>}
      {hraci && hraci.length === 0 && !forma && <p className="ov-prazdno">Zatím žádní hráči. Přidej prvního.</p>}

      <ul className="hr-seznam">
        {hraci?.map((h) =>
          forma?.id === h.id ? (
            <li key={h.id} className="hr-karta upravovany">
              <FormularHrace c={c} forma={forma} onZmena={setForma} onUlozit={ulozit} onZrusit={() => setForma(null)} pracuje={pracuje === 'uloz'} />
            </li>
          ) : (
            <li key={h.id} className="hr-karta">
              <div className="hr-hlava">
                <span className="hr-barva" style={{ background: h.barva }} aria-hidden="true" />
                <div className="hr-text">
                  <b>{h.jmeno}</b>
                  <span>{h.postava || 'bez postavy'}</span>
                  <small>{h.email || 'bez e-mailu'} · {datumPozvani(h.pozvano)}</small>
                </div>
                <button type="button" className="ov-tl maly" onClick={() => upravit(h)} aria-label={`Upravit hráče ${h.jmeno}`}>
                  ✎
                </button>
                <button type="button" className="ov-tl maly nebezpecne" disabled={pracuje === `smaz${h.id}`} onClick={() => smazat(h)} aria-label={`Smazat hráče ${h.jmeno}`}>
                  🗑
                </button>
              </div>
              <div className="hr-akce">
                <button type="button" className="ov-tl" onClick={() => setZprava(h)}>
                  ✉ Napsat soukromě
                </button>
                <button type="button" className="ov-tl" onClick={() => vizitka(h)}>
                  🪪 Vizitka na TV
                </button>
                <button type="button" className="ov-tl" onClick={() => kopirovat(h)}>
                  Kopírovat odkaz
                </button>
                {umiSdilet && (
                  <button type="button" className="ov-tl" onClick={() => sdilet(h)}>
                    Sdílet
                  </button>
                )}
                <button type="button" className="ov-tl" disabled={!h.email || pracuje === `poz${h.id}`} onClick={() => pozvat(h)} title={h.email ? '' : 'Hráč nemá vyplněný e-mail'}>
                  {pracuje === `poz${h.id}` ? 'Odesílám…' : 'Poslat pozvánku'}
                </button>
                <button type="button" className="ov-tl" disabled={pracuje === `klic${h.id}`} onClick={() => novyOdkaz(h)}>
                  Nový odkaz
                </button>
              </div>
            </li>
          ),
        )}
      </ul>

      {forma && forma.id == null ? (
        <div className="hr-karta upravovany">
          <FormularHrace c={c} forma={forma} onZmena={setForma} onUlozit={ulozit} onZrusit={() => setForma(null)} pracuje={pracuje === 'uloz'} />
        </div>
      ) : (
        <div className="ov-dva">
          <button type="button" className="ov-tl zlate" onClick={() => setForma({ jmeno: '', postava: '', email: '', barva: dalsiBarva(hraci ?? []), profil: PRAZDNY_PROFIL })}>
            + Přidat hráče
          </button>
          <button type="button" className="ov-tl" disabled={!sEmailem || pracuje === 'vsem'} onClick={rozeslat} title={sEmailem ? '' : 'Žádný hráč nemá e-mail'}>
            {pracuje === 'vsem' ? 'Odesílám…' : `Rozeslat všem${sEmailem ? ` (${sEmailem})` : ''}`}
          </button>
        </div>
      )}
      {zprava && <ZpravyHracum c={c} hrac={zprava} onZavrit={() => setZprava(null)} />}
    </Sheet>
  );
}

function FormularHrace({ c, forma, onZmena, onUlozit, onZrusit, pracuje }: { c: Ctx; forma: Formular; onZmena: (f: Formular) => void; onUlozit: () => void; onZrusit: () => void; pracuje: boolean }) {
  const platnyEmail = !forma.email.trim() || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(forma.email.trim());
  return (
    <form
      className="hr-formular"
      onSubmit={(e) => {
        e.preventDefault();
        onUlozit();
      }}
    >
      <label className="ov-pole">
        <span>Jméno hráče</span>
        <input type="text" value={forma.jmeno} maxLength={80} autoFocus onChange={(e) => onZmena({ ...forma, jmeno: e.target.value })} placeholder="např. Honza" />
      </label>
      <label className="ov-pole">
        <span>Postava</span>
        <input type="text" value={forma.postava} maxLength={80} onChange={(e) => onZmena({ ...forma, postava: e.target.value })} placeholder="např. Turgen" />
      </label>
      <label className="ov-pole">
        <span>E-mail (pro pozvánku)</span>
        <input type="email" inputMode="email" autoComplete="off" value={forma.email} maxLength={200} onChange={(e) => onZmena({ ...forma, email: e.target.value })} placeholder="hrac@example.cz" aria-invalid={!platnyEmail} />
        {!platnyEmail && <small className="hr-chyba">Neplatný e-mail</small>}
      </label>
      <div className="ov-pole">
        <span>Barva</span>
        <div className="hr-barvy" role="radiogroup" aria-label="Barva hráče">
          {BARVY_HRACU.map((b) => (
            <button key={b} type="button" role="radio" aria-checked={forma.barva.toLowerCase() === b} aria-label={`Barva ${b}`} className={forma.barva.toLowerCase() === b ? 'aktivni' : ''} style={{ background: b }} onClick={() => onZmena({ ...forma, barva: b })} />
          ))}
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(forma.barva) ? forma.barva : '#3b82f6'} onChange={(e) => onZmena({ ...forma, barva: e.target.value })} aria-label="Vlastní barva" />
        </div>
      </div>
      {forma.id != null && <ProfilEditor c={c} jmeno={forma.postava || forma.jmeno} barva={forma.barva} profil={forma.profil} onZmena={(profil) => onZmena({ ...forma, profil })} />}
      <div className="ov-dva">
        <button type="button" className="ov-tl" onClick={onZrusit}>
          Zrušit
        </button>
        <button type="submit" className="ov-tl zlate" disabled={pracuje || !forma.jmeno.trim() || !platnyEmail}>
          {pracuje ? 'Ukládám…' : forma.id ? 'Uložit' : 'Přidat'}
        </button>
      </div>
    </form>
  );
}
