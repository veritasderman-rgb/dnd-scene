import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import type { Mapa, Token, Ucastnik } from '../types';
import { sloucitStav } from '../types';
import Tip from '../spolecne/Tip';
import { Prepinac, Sheet } from './Komponenty';
import HraciPridani, { BARVY_HRACU, JE_EMAIL, zapnoutTelefonyPoPrvnimHraci } from './HraciPridani';
import { PozvankySheet, QrSheet } from './HraciPozvanky';
export { BARVY_HRACU };
import type { Ctx } from './Komponenty';
import { predstavitDruzinu, ProfilEditor, usePredstaveni, zrusitPredstaveni } from './Vizitky';
import type { ProfilHrace } from './Vizitky';
import ZpravyHracum from './ZpravyHracum';
import { PoleZetonu, ZetonNahled } from './ZetonPostavy';
import { mapySeZetonem, obnovitZetonHrace, polozitNaMapu } from '../mapa/zetonyHracu';

export async function zkopirovatText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch { // Clipboard API není dostupné, zkusí se starší způsob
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
    } catch (err) {
      console.warn('Kopírování do schránky selhalo', err);
      return false;
    }
  }
}

function datumPozvani(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric' });
}

interface Formular {
  id?: number;
  jmeno: string;
  postava: string;
  email: string;
  barva: string;
  zeton: string | null;
  profil: ProfilHrace;
}

const PRAZDNY_PROFIL: ProfilHrace = { portret: null, citat: '', popis: '', bonusy: {} };

/** Žetony, které patří hráči (pole `hrac` = id účastníka jako text). */
function zetonyHrace(tokeny: Token[], id: number) {
  return tokeny.filter((t) => String(t.hrac ?? '') === String(id));
}

export default function Hraci({ c, onZavrit }: { c: Ctx; onZavrit: () => void }) {
  const [hraci, setHraci] = useState<Ucastnik[] | null>(null);
  const [forma, setForma] = useState<Formular | null>(null);
  const [pracuje, setPracuje] = useState<string | null>(null);
  const [zprava, setZprava] = useState<Ucastnik | null>(null);
  const [pozvanky, setPozvanky] = useState(false);
  const [qr, setQr] = useState<Ucastnik | null>(null);
  const predstaveni = usePredstaveni();
  const nastaveni = sloucitStav(c.stav).hraci;

  /* žetony na mapě: výchozí je mapa, kterou teď ukazuje TV, jinak první mapa dobrodružství */
  const aktivni = c.stul.aktivniMapa;
  const [mapaId, setMapaId] = useState<number | null>(aktivni?.id ?? c.stul.mapy[0]?.id ?? null);
  const [mapa, setMapa] = useState<Mapa | null>(aktivni && aktivni.id === mapaId ? aktivni : null);
  const mapaZive = aktivni && aktivni.id === mapaId ? aktivni : null;
  const tokeny = (mapaZive ?? mapa)?.tokeny ?? [];
  const nactiMapu = useCallback(
    async (mid: number) => {
      try {
        setMapa(await api.mapa(mid));
      } catch (e) {
        c.chyba('Nepodařilo se načíst mapu', e);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  useEffect(() => {
    if (mapaId != null && !(aktivni && aktivni.id === mapaId)) void nactiMapu(mapaId);
  }, [mapaId, aktivni, nactiMapu]);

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
      const puvodni = forma.id != null ? (hraci ?? []).find((x) => x.id === forma.id) : undefined;
      if (forma.id != null) await api.upravitHrace(c.id, forma.id, { ...zaklad, ...forma.profil, zeton: forma.zeton });
      else {
        await api.ulozitHrace(c.id, { ...zaklad, zeton: forma.zeton, portret: forma.profil.portret });
        zapnoutTelefonyPoPrvnimHraci(c, hraci?.length ?? 0);
      }
      setForma(null);
      c.obnovit();
      await nacist();
      if (forma.id != null && puvodni && (puvodni.zeton ?? null) !== forma.zeton) {
        await nabidnoutObnoveniZetonu({ id: forma.id, ...zaklad, zeton: forma.zeton, portret: forma.profil.portret });
      }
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
      c.obnovit();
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
      zeton: h.zeton ?? v?.zeton ?? null,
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

  const pozvat = async (h: Ucastnik) => {
    if (!h.email) return;
    if (h.pozvano && !window.confirm(`${h.jmeno} už pozvánku dostal(a). Poslat ji znovu na ${h.email}?`)) return;
    setPracuje(`poz${h.id}`);
    try {
      const r = await api.pozvatHrace(c.id, [h.id]);
      const v = r.vysledky.find((x) => x.id === h.id);
      if (v?.ok) c.info(`Pozvánka odeslána: ${h.email}`);
      else c.chyba(`Nepodařilo se odeslat pozvánku${v?.chyba ? `: ${v.chyba}` : ''}`);
      await nacist();
    } catch (e) {
      c.chyba('Nepodařilo se odeslat pozvánku', e);
    }
    setPracuje(null);
  };

  const novyOdkaz = async (h: Ucastnik) => {
    if (!window.confirm(`Vyměnit odkaz hráče ${h.jmeno}? Starý odkaz přestane fungovat (kdo ho má, neuvidí nic) a pozvánku s novým odkazem budeš muset poslat znovu.`)) return;
    setPracuje(`klic${h.id}`);
    try {
      await api.novyOdkazHrace(c.id, h.id);
      c.info(`Odkaz vyměněn: ${h.jmeno}`);
      await nacist();
    } catch (e) {
      c.chyba('Nepodařilo se vyměnit odkaz', e);
    }
    setPracuje(null);
  };

  /** Přiřadí žeton hráči (token.hrac = id hráče) nebo ho odebere; vždy z čerstvě načtené mapy, aby se nepřepsal pohyb žetonů. */
  const prirazeni = async (h: Ucastnik, tokenId: string, pridat: boolean) => {
    if (mapaId == null) return;
    setPracuje(`zet${h.id}`);
    try {
      const cerstva = await api.mapa(mapaId);
      const novy = cerstva.tokeny.map((t) => (t.id === tokenId ? { ...t, hrac: pridat ? String(h.id) : null } : t));
      await api.zmenitMapu(mapaId, { tokeny: novy });
      setMapa({ ...cerstva, tokeny: novy });
      const t = cerstva.tokeny.find((x) => x.id === tokenId);
      c.info(pridat ? `Žeton ${t?.nazev || ''} patří hráči ${h.jmeno}` : `Žeton ${t?.nazev || ''} už nepatří nikomu`);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se přiřadit žeton', e);
    }
    setPracuje(null);
  };

  /** Po změně žetonu nabídne přepsání obrázku u žetonů hráče na všech mapách, kde ho má. */
  const nabidnoutObnoveniZetonu = async (h: { id: number; jmeno: string; postava: string; barva: string; zeton: string | null; portret: string | null }) => {
    try {
      const mapyIds = await mapySeZetonem(c.stul.mapy, h.id);
      if (!mapyIds.length) return;
      const nazvy = c.stul.mapy.filter((m) => mapyIds.includes(m.id)).map((m) => m.nazev);
      const text = mapyIds.length === 1 ? `na mapě „${nazvy[0]}“` : `na ${mapyIds.length} mapách (${nazvy.slice(0, 3).join(', ')}${nazvy.length > 3 ? '…' : ''})`;
      if (!window.confirm(`Hráč ${h.postava || h.jmeno} má žeton ${text}. Aktualizovat jeho obrázek i tam?`)) return;
      const n = await obnovitZetonHrace(mapyIds, h);
      c.info(n === 1 ? 'Žeton aktualizován na 1 mapě' : `Žeton aktualizován na mapách: ${n}`);
      if (mapaId != null) await nactiMapu(mapaId);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se aktualizovat žetony na mapách', e);
    }
  };

  /** Položí žeton hráče (nebo všech hráčů) na vybranou mapu; kdo tam žeton už má, tomu se jen obnoví obrázek. */
  const naMapu = async (komu: Ucastnik[]) => {
    if (mapaId == null || !komu.length) return;
    setPracuje(komu.length === 1 ? `mapa${komu[0].id}` : 'mapaVse');
    try {
      const v = await polozitNaMapu(mapaId, komu);
      const bez = komu.filter((h) => !h.zeton && !h.portret).length;
      const casti = [v.pridano ? `na mapu přidáno: ${v.pridano}` : '', v.aktualizovano ? `aktualizováno: ${v.aktualizovano}` : '', bez ? `bez obrázku (barevný kruh): ${bez}` : ''].filter(Boolean);
      c.info(`${mapaNazev ? `${mapaNazev}: ` : ''}${casti.join(', ') || 'beze změny'}`);
      await nactiMapu(mapaId);
      c.obnovit();
    } catch (e) {
      c.chyba('Nepodařilo se položit žeton na mapu', e);
    }
    setPracuje(null);
  };

  const nastavit = (zmena: Partial<typeof nastaveni>) => c.zmenit({ hraci: { ...nastaveni, ...zmena, ...('zapnuto' in zmena ? { nastavenoRucne: true } : {}) } });

  const umiSdilet = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const seznam = hraci ?? [];
  const sEmailem = seznam.filter((h) => h.email);
  const pozvanychPocet = sEmailem.filter((h) => h.pozvano).length;
  const kPozvani = sEmailem.length - pozvanychPocet;
  const mapaNazev = c.stul.mapy.find((m) => m.id === mapaId)?.nazev;

  return (
    <Sheet nadpis="Hráči" onZavrit={onZavrit} plny siroky>
      <p className="hr-napoveda">Každý hráč dostane vlastní odkaz. V telefonu uvidí mapu, handouty a iniciativu, hází kostkou a hýbe jen svou postavou.</p>

      {!nastaveni.zapnuto && seznam.length > 0 && (
        <div className="hr-varovani" role="alert">
          <span>
            <b>Hráčské telefony jsou vypnuté.</b> Osobní odkazy hráčů zatím nic neukazují.
          </span>
          <button type="button" className="ov-tl zlate" style={{ marginTop: 0 }} onClick={() => nastavit({ zapnuto: true })}>
            Zapnout
          </button>
        </div>
      )}

      <div className={`hr-pohled ${nastaveni.zapnuto ? 'zap' : ''}`}>
        <div className="hr-pohled-radek">
          <Prepinac
            zapnuto={nastaveni.zapnuto}
            onZmena={(v) => nastavit({ zapnuto: v })}
            popisek="Hráčské telefony"
            tip="Když jsou zapnuté, osobní odkazy hráčů ukazují mapu, handouty, iniciativu a jejich postavu. Když jsou vypnuté, odkazy fungují, ale nic neukážou. Hodí se vypnout mezi sezeními."
          />
          <span className={`hr-pohled-badge ${nastaveni.zapnuto ? 'zap' : ''}`} aria-hidden="true">
            {nastaveni.zapnuto ? 'zapnuto' : 'vypnuto'}
          </span>
        </div>
        <p className="hr-pohled-stav" aria-live="polite">
          {nastaveni.zapnuto ? 'Hráči teď na telefonech vidí mapu a svou postavu.' : 'Vypnuto: osobní odkazy zatím nic neukazují. Zapni před začátkem hry.'}
        </p>
      </div>

      <div className="hr-nastaveni">
        <Prepinac
          zapnuto={nastaveni.pohybZetonu}
          onZmena={(v) => nastavit({ pohybZetonu: v })}
          popisek="Hráči smí hýbat svými žetony"
          tip="Hráč posouvá na mapě jen žeton, který mu přiřadíš (viz „Žeton na mapě“ u hráče). Cizí žetony se ho nijak netýkají."
        />
        <Prepinac
          zapnuto={nastaveni.kostky}
          onZmena={(v) => nastavit({ kostky: v })}
          popisek="Hráči smí házet kostkou na TV"
          tip="Hod hráče z telefonu se zobrazí na televizi jako veřejný hod. Vypnuto: hráči mohou házet jen sami pro sebe."
        />
        <Prepinac
          zapnuto={Boolean(nastaveni.vlastniHp)}
          onZmena={(v) => nastavit({ vlastniHp: v })}
          popisek="Hráči si sami upravují HP své postavy"
          tip="Hráč si na telefonu odečte zásah nebo přičte léčení u svého žetonu, takže ty to nemusíš dělat. Funguje jen u žetonů přiřazených hráči."
        />
      </div>

      <section className="hr-pozvanky" aria-label="Pozvánky">
        <div className="ov-podnadpis ov-tipbox">
          Pozvánky e-mailem
          <Tip nadpis="Pozvánky">
            Každému hráči s e-mailem pošleš zprávu s jeho osobním odkazem. Nejdřív uvidíš seznam příjemců a teprve potom se něco odešle.
          </Tip>
        </div>
        <p className="hr-souhrn" aria-live="polite">
          {hraci === null
            ? 'Načítám…'
            : seznam.length === 0
              ? 'Zatím žádní hráči.'
              : `${seznam.length} ${seznam.length === 1 ? 'hráč' : seznam.length < 5 ? 'hráči' : 'hráčů'} · s e-mailem ${sEmailem.length} · pozvánku dostalo ${pozvanychPocet}`}
        </p>
        <button type="button" className="ov-tl zlate siroke" style={{ marginTop: 0 }} disabled={!sEmailem.length} onClick={() => setPozvanky(true)} title={sEmailem.length ? '' : 'Nikdo nemá vyplněný e-mail'}>
          ✉ Rozeslat pozvánky{kPozvani ? ` (${kPozvani})` : sEmailem.length ? ' znovu…' : ''}
        </button>
      </section>

      <HraciPridani c={c} hraci={seznam} onPridano={nacist} />

      <div className="ov-podnadpis">Družina {hraci ? `(${hraci.length})` : ''}</div>
      {seznam.length > 0 && (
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
      {hraci && hraci.length === 0 && <p className="ov-prazdno">Zatím žádní hráči. Přidej prvního nahoře, nebo vlož celý seznam najednou.</p>}

      {c.stul.mapy.length > 0 && seznam.length > 0 && (
        <label className="ov-pole-radek hr-mapa-vyber ov-tipbox">
          <span>
            Mapa pro žetony
            <Tip nadpis="Žeton na mapě">Vyber mapu, na které chceš hráčům přiřadit žetony. Výchozí je mapa, kterou teď ukazuje TV. Přiřazení platí jen pro tuto mapu.</Tip>
          </span>
          <select value={mapaId ?? ''} onChange={(e) => { setMapa(null); setMapaId(Number(e.target.value)); }}>
            {c.stul.mapy.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nazev}
                {aktivni?.id === m.id ? ' (na TV)' : ''}
              </option>
            ))}
          </select>
        </label>
      )}
      {mapaId != null && seznam.length > 0 && (
        <button type="button" className="ov-tl siroke" disabled={pracuje === 'mapaVse'} onClick={() => void naMapu(seznam)} title="Položí žetony všech hráčů v řadě na vybranou mapu">
          {pracuje === 'mapaVse' ? 'Pokládám…' : `🗺 Všechny na mapu${mapaNazev ? ` (${mapaNazev})` : ''}`}
        </button>
      )}

      <ul className="hr-seznam">
        {seznam.map((h) => {
          if (forma?.id === h.id) {
            return (
              <li key={h.id} className="hr-karta upravovany">
                <FormularHrace c={c} forma={forma} onZmena={setForma} onUlozit={ulozit} onZrusit={() => setForma(null)} pracuje={pracuje === 'uloz'} />
              </li>
            );
          }
          const moje = zetonyHrace(tokeny, h.id);
          const volne = tokeny.filter((t) => String(t.hrac ?? '') !== String(h.id));
          const hracske = volne.filter((t) => t.kategorie === 'hrac');
          const popisZetonu = (t: Token) => {
            const maJineho = t.hrac != null && String(t.hrac) !== '';
            const jiny = maJineho ? seznam.find((x) => String(x.id) === String(t.hrac)) : null;
            return `${t.nazev || 'Žeton'}${jiny ? ` (patří: ${jiny.postava || jiny.jmeno})` : ''}`;
          };
          const datum = datumPozvani(h.pozvano);
          return (
            <li key={h.id} className="hr-karta">
              <div className="hr-hlava">
                <ZetonNahled zeton={h.zeton} barva={h.barva} nazev={h.postava || h.jmeno} velikost={48} />
                <div className="hr-text">
                  <b>{h.jmeno}</b>
                  <span>{h.postava || 'bez postavy'}</span>
                  {h.email && <small>{h.email}</small>}
                </div>
              </div>
              <div className="hr-stavy" aria-label={`Stav hráče ${h.jmeno}`}>
                {!h.email ? (
                  <span className="hr-stitek">bez e-mailu (nepovinné)</span>
                ) : h.pozvano ? (
                  <span className="hr-stitek ok">✓ pozvánka odeslána{datum ? ` ${datum}` : ''}</span>
                ) : (
                  <span className="hr-stitek">pozvánka neodeslána</span>
                )}
                <span className={`hr-stitek ${nastaveni.zapnuto ? 'ok' : 'varovani'}`}>{nastaveni.zapnuto ? 'telefony zapnuty' : 'telefony vypnuty'}</span>
                {mapaId != null && (
                  <span className={`hr-stitek ${moje.length ? 'ok' : ''}`}>{moje.length ? `žeton: ${moje.map((t) => t.nazev || 'Žeton').join(', ')}` : 'není na mapě'}</span>
                )}
              </div>

              <div className="hr-akce">
                <button
                  type="button"
                  className="ov-tl hr-na-mapu"
                  disabled={mapaId == null || pracuje === `mapa${h.id}`}
                  onClick={() => void naMapu([h])}
                  title={mapaId == null ? 'Dobrodružství nemá žádnou mapu' : moje.length ? 'Obnoví obrázek a jméno žetonu na vybrané mapě' : 'Položí žeton hráče na vybranou mapu'}
                >
                  {pracuje === `mapa${h.id}` ? 'Pokládám…' : moje.length ? '🗺 Žeton (obnovit)' : '🗺 Na mapu'}
                </button>
                <button type="button" className="ov-tl" onClick={() => kopirovat(h)} title="Zkopíruje osobní odkaz hráče">
                  🔗 Odkaz
                </button>
                <button type="button" className="ov-tl" onClick={() => upravit(h)} aria-label={`Upravit hráče ${h.jmeno}`}>
                  ✎ Upravit
                </button>
                <ViceMenu
                  nadpis={h.jmeno}
                  polozky={[
                    { klic: 'qr', popisek: 'QR kód', onClick: () => setQr(h) },
                    ...(umiSdilet ? [{ klic: 'sdilet', popisek: 'Sdílet odkaz', onClick: () => void sdilet(h) }] : []),
                    {
                      klic: 'pozvat',
                      popisek: h.pozvano ? 'Poslat pozvánku znovu' : 'Poslat pozvánku',
                      onClick: () => void pozvat(h),
                      disabled: !h.email || pracuje === `poz${h.id}`,
                      title: h.email ? undefined : 'Hráč nemá vyplněný e-mail',
                    },
                    { klic: 'odkaz', popisek: 'Vyměnit odkaz', onClick: () => void novyOdkaz(h), disabled: pracuje === `klic${h.id}`, title: 'Starý odkaz přestane fungovat' },
                    { klic: 'zprava', popisek: '✉ Napsat soukromě', onClick: () => setZprava(h) },
                    { klic: 'vizitka', popisek: '🪪 Vizitka na TV', onClick: () => vizitka(h) },
                    { klic: 'smazat', popisek: '🗑 Smazat hráče…', onClick: () => void smazat(h), disabled: pracuje === `smaz${h.id}`, nebezpecne: true },
                  ]}
                />
              </div>

              {mapaId != null && (
                <div className="hr-zeton">
                  <label className="ov-pole-radek">
                    <span>Žeton na mapě{mapaNazev ? ` (${mapaNazev})` : ''}</span>
                    <select
                      value=""
                      disabled={pracuje === `zet${h.id}` || hracske.length === 0}
                      onChange={(e) => e.target.value && prirazeni(h, e.target.value, true)}
                      aria-label={`Přiřadit žeton hráči ${h.jmeno}`}
                    >
                      <option value="">{hracske.length === 0 ? (moje.length ? 'žádný další žeton hráče' : 'není co přiřadit') : '＋ přiřadit žeton…'}</option>
                      {hracske.map((t) => (
                        <option key={t.id} value={t.id}>
                          {popisZetonu(t)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {hracske.length === 0 && moje.length === 0 && <small className="hr-bez-zetonu">Na této mapě není žádný žeton hráče – polož ho tlačítkem Na mapu</small>}
                  {moje.length > 0 && (
                    <div className="hr-zetony-chips">
                      {moje.map((t) => (
                        <button key={t.id} type="button" className="kn-stitek" disabled={pracuje === `zet${h.id}`} onClick={() => prirazeni(h, t.id, false)} aria-label={`Odebrat žeton ${t.nazev || 'Žeton'} hráči ${h.jmeno}`}>
                          {t.nazev || 'Žeton'} ✕
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {forma && forma.id == null && (
        <div className="hr-karta upravovany">
          <FormularHrace c={c} forma={forma} onZmena={setForma} onUlozit={ulozit} onZrusit={() => setForma(null)} pracuje={pracuje === 'uloz'} />
        </div>
      )}
      {zprava && <ZpravyHracum c={c} hrac={zprava} onZavrit={() => setZprava(null)} />}
      {qr && <QrSheet hrac={qr} onZavrit={() => setQr(null)} />}
      {pozvanky && <PozvankySheet c={c} hraci={seznam} onZavrit={() => setPozvanky(false)} onHotovo={nacist} />}
    </Sheet>
  );
}

interface PolozkaVice {
  klic: string;
  popisek: string;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
  nebezpecne?: boolean;
}

/** Menu „Více“ u hráče: na telefonu spodní list, na počítači rozbalovací nabídka. Nic z akcí se neodebírá, jen schovává. */
function ViceMenu({ nadpis, polozky }: { nadpis: string; polozky: PolozkaVice[] }) {
  const [otevreno, setOtevreno] = useState(false);
  const koren = useRef<HTMLDivElement>(null);
  const siroke = typeof window !== 'undefined' && window.matchMedia?.('(min-width: 900px)').matches;
  useEffect(() => {
    if (!otevreno || !siroke) return;
    const mimo = (e: MouseEvent) => {
      if (koren.current && !koren.current.contains(e.target as Node)) setOtevreno(false);
    };
    const klavesa = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOtevreno(false);
    };
    document.addEventListener('mousedown', mimo);
    document.addEventListener('keydown', klavesa);
    return () => {
      document.removeEventListener('mousedown', mimo);
      document.removeEventListener('keydown', klavesa);
    };
  }, [otevreno, siroke]);
  const volba = (p: PolozkaVice) => {
    setOtevreno(false);
    p.onClick();
  };
  const tlacitka = polozky.map((p) => (
    <button key={p.klic} type="button" role="menuitem" className={`ov-tl hr-vice-polozka ${p.nebezpecne ? 'nebezpecne' : ''}`} disabled={p.disabled} title={p.title} onClick={() => volba(p)}>
      {p.popisek}
    </button>
  ));
  return (
    <div className="hr-vice" ref={koren}>
      <button type="button" className="ov-tl" aria-haspopup="menu" aria-expanded={otevreno} onClick={() => setOtevreno((v) => !v)} aria-label={`Více akcí pro hráče ${nadpis}`}>
        Více ▾
      </button>
      {otevreno && siroke && (
        <div className="hr-vice-menu" role="menu">
          {tlacitka}
        </div>
      )}
      {otevreno && !siroke && (
        <Sheet nadpis={`Více: ${nadpis}`} onZavrit={() => setOtevreno(false)}>
          <div className="hr-vice-sheet" role="menu">
            {tlacitka}
          </div>
        </Sheet>
      )}
    </div>
  );
}

function FormularHrace({ c, forma, onZmena, onUlozit, onZrusit, pracuje }: { c: Ctx; forma: Formular; onZmena: (f: Formular) => void; onUlozit: () => void; onZrusit: () => void; pracuje: boolean }) {
  const platnyEmail = !forma.email.trim() || JE_EMAIL.test(forma.email.trim());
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
        <span>
          E-mail <em className="hr-nepovinne">nepovinné, jen pro rozeslání odkazu</em>
        </span>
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
      <PoleZetonu
        c={c}
        jmeno={forma.jmeno}
        postava={forma.postava}
        barva={forma.barva}
        zeton={forma.zeton}
        portret={forma.profil.portret}
        onZmena={(v) => onZmena({ ...forma, zeton: v.zeton, profil: { ...forma.profil, portret: v.portret } })}
      />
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
