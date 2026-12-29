import type {
  Bestie, BestiePrehled, DruhKnihovny, Handout, KategorieZetonu, Mapa, Nepritel, PolozkaKnihovny, PollOdpoved, Preset, Stav, Stul,
  StulPrehled, Udalost, Scena, Ucastnik, ZaznamDeniku, Zeton, Zvuk, Npc, Cutscena, Statistiky, Zahada, SadaNepratel, Nastenka,
  KouzloPrehled, Kouzlo, Zapisek, ZpravaHraci, HracVerejny,
} from './types';
import type { SpravaPrehled, SpravaDobrodruzstvi, ZpravaZpetneVazby, TypZpetneVazby, ZalohaDobrodruzstvi } from './types';
import { dalsiSeq, noveKid, poslat, stulZAdresy } from './hdmi/kanal';
import type { ZmenaMapyKanal } from './hdmi/kanal';

const PIN_KLIC = 'dnd-scene-pin';

export function nacistPin() {
  try {
    return localStorage.getItem(PIN_KLIC) || '';
  } catch { // localStorage může být nedostupný (soukromý režim), použije se výchozí hodnota
    return '';
  }
}

export function ulozitPin(pin: string) {
  try {
    localStorage.setItem(PIN_KLIC, pin);
  } catch {
    /* soukromý režim */
  }
}

export class ChybaApi extends Error {
  /** dobrodružství má vlastníka a požadavek nemá přístup → místo PINu je potřeba přihlášení */
  prihlaseni = false;
  /** přihlášený účet nemá k dobrodružství přístup (403) */
  jinyUcet = false;
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** Poslední odmítnutí kvůli chybějícímu přihlášení (pro stránky PJ, které jinak ukazují obrazovku s PINem). */
let posledniPrihlaseni: { jinyUcet: boolean } | null = null;
/** Má obrazovka „PIN“ místo toho ukázat přihlášení účtem? */
export function chcePrihlaseni() {
  return posledniPrihlaseni;
}
export function zapomenoutPrihlaseni() {
  posledniPrihlaseni = null;
}

function chybaZOdpovedi(data: unknown, status: number) {
  const d = data as { chyba?: string; prihlaseni?: boolean; jinyUcet?: boolean };
  // 403 kvůli účtu se pro stránky chová jako 401 (ukážou přihlášení), původní kód zůstane ve zprávě
  const e = new ChybaApi(d.chyba || `Chyba ${status}`, d.prihlaseni ? 401 : status);
  if (d.prihlaseni) {
    e.prihlaseni = true;
    e.jinyUcet = Boolean(d.jinyUcet);
    posledniPrihlaseni = { jinyUcet: e.jinyUcet };
  } else if (status === 401) {
    posledniPrihlaseni = null;
  }
  return e;
}

async function volat<T>(cesta: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const pin = nacistPin();
  if (pin) headers.set('x-pin', pin);
  if (init.body && typeof init.body === 'string' && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  // cookie relace (HttpOnly) posílá prohlížeč sám – jen na stejný web
  const res = await fetch(cesta, { ...init, headers, cache: 'no-store', credentials: 'same-origin' });
  const data = await res.json().catch(() => /* odpověď bez JSON (např. chyba proxy), chybu určí stavový kód */ ({}));
  if (!res.ok) throw chybaZOdpovedi(data, res.status);
  // ostatní záložky (TV na kabelu) se po změně na serveru hned zeptají, nečekají na další kolo pollingu
  const metoda = (init.method || 'GET').toUpperCase();
  if (metoda !== 'GET' && !BEZ_NAPOVEDY.test(cesta) && !(metoda === 'PATCH' && /^\/api\/(stul|mapa)\?id=[^&]+$/.test(cesta))) naznacitZmenu(cesta);
  return data as T;
}

/** Volání, která už posílají vlastní zprávy kanálu (nebo se TV netýkají). */
const BEZ_NAPOVEDY = /^\/api\/(poll|hraci\?k=)|[?&]akce=(udalost|denik|zapisek|zprava)\b/;

function naznacitZmenu(cesta: string) {
  const m = /[?&](?:id|stul)=([^&]+)/.exec(cesta);
  // u /api/stul?id=… je id dobrodružství; jinde (mapa, knihovna, upload…) ho vezmi z adresy stránky
  const id = cesta.startsWith('/api/stul?') || cesta.startsWith('/api/upload?') || cesta.startsWith('/api/hraci?stul=') ? m?.[1] : stulZAdresy();
  poslat(id ?? stulZAdresy(), { druh: 'obnovit' });
}

/** PATCH stavu: kanálem hned (před odpovědí serveru), po uložení i s verzí. */
async function zmenitStavSKanalem(id: string, zmena: Partial<Stav>) {
  const seq = dalsiSeq();
  poslat(id, { druh: 'stav', seq, zmena });
  try {
    const r = await volat<{ verze: number }>(`/api/stul?id=${id}`, { method: 'PATCH', body: JSON.stringify(zmena) });
    poslat(id, { druh: 'stavOk', seq, verze: r.verze });
    return r;
  } catch (e) {
    poslat(id, { druh: 'stavChyba', seq });
    throw e;
  }
}

/** Událost: kanálem hned (s id z prohlížeče `kid`, podle kterého TV pozná duplicitu z pollingu), pak na server. */
function udalostSKanalem(id: string, u: Udalost) {
  const kid = noveKid();
  const s = { ...u, kid };
  poslat(id, { druh: 'udalost', u: s });
  return volat<{ id: number }>(`/api/stul?id=${id}&akce=udalost`, { method: 'POST', body: JSON.stringify(s) });
}

/** PATCH mapy. `seq` = změna už odešla kanálem (Ukladac v editoru ji posílá hned při úpravě). */
async function zmenitMapuSKanalem(mapaId: number, zmena: ZmenaMapyKanal, seq?: number) {
  const stul = stulZAdresy();
  const s = seq ?? dalsiSeq();
  if (seq == null) poslat(stul, { druh: 'mapa', seq: s, mapaId, zmena });
  try {
    const r = await volat<{ verze: number }>(`/api/mapa?id=${mapaId}`, { method: 'PATCH', body: JSON.stringify(zmena) });
    poslat(stul, { druh: 'mapaOk', seq: s, mapaId, verze: r.verze });
    return r;
  } catch (e) {
    poslat(stul, { druh: 'mapaChyba', seq: s, mapaId });
    throw e;
  }
}

export const api = {
  /** Dobrodružství přihlášeného účtu (bez přihlášení prázdné pole). */
  seznamStolu: () => volat<StulPrehled[]>('/api/stoly'),
  novyStul: (nazev: string) => volat<{ id: string; nazev: string }>('/api/stoly', { method: 'POST', body: JSON.stringify({ nazev }) }),
  smazatStul: (id: string) => volat<{ ok: true }>(`/api/stoly?id=${id}`, { method: 'DELETE' }),

  /** Celé dobrodružství pro stránky PJ (bez přístupu 401 → přihlášení nebo PIN). */
  stul: (id: string) => volat<Stul>(`/api/stul?id=${id}&pj`),
  /** Pošli celé klíče nejvyšší úrovně, např. { text: {...celý objekt...} } nebo { tma: 0.5 }. */
  zmenitStav: (id: string, zmena: Partial<Stav>) => zmenitStavSKanalem(id, zmena),
  /** Jednorázová událost; okamžitě ji dostanou i ostatní záložky (TV na kabelu). */
  udalost: (id: string, u: Udalost) => udalostSKanalem(id, u),
  prejmenovatStul: (id: string, nazev: string) =>
    volat<{ ok: true }>(`/api/stul?id=${id}&akce=prejmenovat`, { method: 'POST', body: JSON.stringify({ nazev }) }),
  prejmenovatScenu: (id: string, scenaId: number, nazev: string) =>
    volat<{ ok: true }>(`/api/stul?id=${id}&akce=scena`, { method: 'POST', body: JSON.stringify({ scenaId, nazev }) }),
  poradiScen: (id: string, poradi: number[]) =>
    volat<{ ok: true }>(`/api/stul?id=${id}&akce=poradi`, { method: 'POST', body: JSON.stringify({ poradi }) }),
  smazatScenu: (id: string, scenaId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&scena=${scenaId}`, { method: 'DELETE' }),
  smazatZvuk: (id: string, zvukId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&zvuk=${zvukId}`, { method: 'DELETE' }),

  poll: (id: string, verze: number, posledniUdalost: number, signal?: AbortSignal) =>
    volat<PollOdpoved>(`/api/poll?id=${id}&v=${verze}&e=${posledniUdalost}`, { signal }),

  nahratScenu: (id: string, data: Blob, nazev: string, sirka: number, vyska: number) =>
    volat<Scena>(
      `/api/upload?id=${id}&druh=scena&nazev=${encodeURIComponent(nazev)}&sirka=${sirka}&vyska=${vyska}`,
      { method: 'POST', body: data, headers: { 'content-type': data.type || 'image/jpeg' } },
    ),
  /** Animovaná scéna z YouTube (video běží na TV ztlumené ve smyčce). */
  pridatVideoScenu: (id: string, url: string, nazev: string) =>
    volat<{ id: number }>(`/api/stul?id=${id}&akce=video`, { method: 'POST', body: JSON.stringify({ url, nazev }) }),

  /* ---------------------------------------------------------------- mapy */
  /** `stulId` musí poslat TV a hráči (bez přihlášení PJ server jinak mapu nevydá). */
  mapa: (mapaId: number, stulId?: string) => volat<Mapa>(`/api/mapa?id=${mapaId}${stulId ? `&stul=${encodeURIComponent(stulId)}` : ''}`),
  /** Pošli jen klíče, které se mění; každý se přepíše celý (např. celé pole tokeny). */
  zmenitMapu: (mapaId: number, zmena: Partial<Pick<Mapa, 'nazev' | 'mrizka' | 'mlha' | 'tokeny' | 'pohled' | 'steny' | 'dynamika' | 'doplnky'>>, seq?: number) =>
    zmenitMapuSKanalem(mapaId, zmena, seq),
  smazatMapu: (mapaId: number) => volat<{ ok: true }>(`/api/mapa?id=${mapaId}`, { method: 'DELETE' }),
  kopieMapy: (mapaId: number) => volat<Mapa>(`/api/mapa?id=${mapaId}&akce=kopie`, { method: 'POST' }),
  youtubeMapa: (id: string, url: string, nazev: string) =>
    volat<Mapa>(`/api/mapa?stul=${id}&akce=youtube`, { method: 'POST', body: JSON.stringify({ url, nazev }) }),
  /** Obrázek mapy (zmenšený v prohlížeči, max ~4 MB) → nová mapa. */
  nahratMapu: (id: string, data: Blob, nazev: string, sirka: number, vyska: number) =>
    volat<Mapa>(`/api/upload?id=${id}&druh=mapa&nazev=${encodeURIComponent(nazev)}&sirka=${sirka}&vyska=${vyska}`, {
      method: 'POST',
      body: data,
      headers: { 'content-type': data.type || 'image/jpeg' },
    }),
  /** tvar = 'puvodni': žeton se na mapě nekreslí do kruhu, ale v původním tvaru (předměty). */
  nahratZeton: (id: string, data: Blob, nazev: string, kategorie: KategorieZetonu | 'postava', tvar?: 'puvodni') =>
    volat<Zeton>(`/api/upload?id=${id}&druh=zeton&nazev=${encodeURIComponent(nazev)}&kategorie=${kategorie}${tvar ? `&tvar=${tvar}` : ''}`, {
      method: 'POST',
      body: data,
      headers: { 'content-type': data.type || 'image/png' },
    }),
  smazatZeton: (id: string, zetonId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&zeton=${zetonId}`, { method: 'DELETE' }),

  /* ---------------------------------------------------------------- knihovna */
  knihovna: (druh?: DruhKnihovny, q = '') =>
    volat<PolozkaKnihovny[]>(`/api/knihovna?${druh ? `druh=${druh}&` : ''}q=${encodeURIComponent(q)}`),
  /** Zkopíruje položku knihovny do dobrodružství. jako = 'mapa' | 'scena' (u animovaných map a map), u žetonů se ignoruje; zvuk se zkopíruje do zvuků dobrodružství. Hudba/ambience se nekopírují – pusť je přes odkaz. */
  pouzitZKnihovny: (id: string, polozka: number, jako: 'mapa' | 'scena' = 'mapa', kategorie?: KategorieZetonu) =>
    volat<{ druh: 'mapa' | 'scena' | 'zeton' | 'zvuk'; id: number; mapa?: Mapa }>(`/api/knihovna?akce=pouzit`, {
      method: 'POST',
      body: JSON.stringify({ stul: id, polozka, jako, kategorie }),
    }),
  /** Import obrázku z libovolné URL (nebo odkazu na YouTube u mapy/scény). */
  importZUrl: (id: string, url: string, jako: 'mapa' | 'scena' | 'zeton' | 'handout', nazev = '', kategorie?: KategorieZetonu) =>
    volat<{ druh: 'mapa' | 'scena' | 'zeton' | 'handout'; id: number; mapa?: Mapa }>(`/api/knihovna?akce=url`, {
      method: 'POST',
      body: JSON.stringify({ stul: id, url, jako, nazev, kategorie }),
    }),

  /* ---------------------------------------------------------------- bestiář a nepřátelé */
  bestiar: (q = '', filtr: { typ?: string; crOd?: number; crDo?: number } = {}) =>
    volat<BestiePrehled[]>(
      `/api/bestiar?q=${encodeURIComponent(q)}${filtr.typ ? `&typ=${encodeURIComponent(filtr.typ)}` : ''}${filtr.crOd != null ? `&crOd=${filtr.crOd}` : ''}${filtr.crDo != null ? `&crDo=${filtr.crDo}` : ''}`,
    ),
  bestie: (klic: string) => volat<Bestie>(`/api/bestiar?klic=${encodeURIComponent(klic)}`),
  /** Uloží nepřítele dobrodružství (bez id = nový). Statblok spočítej na klientovi (src/bestiar.ts). */
  ulozitNepritele: (id: string, n: Omit<Nepritel, 'id'> & { id?: number }) =>
    volat<{ id: number }>(`/api/bestiar?stul=${id}`, { method: 'POST', body: JSON.stringify(n) }),
  smazatNepritele: (id: string, nepritelId: number) =>
    volat<{ ok: true }>(`/api/bestiar?stul=${id}&nepritel=${nepritelId}`, { method: 'DELETE' }),

  /* ---------------------------------------------------------------- presety, handouty, deník, záloha */
  ulozitPreset: (id: string, p: Omit<Preset, 'id' | 'poradi'> & { id?: number }) =>
    volat<{ id: number }>(`/api/stul?id=${id}&akce=preset`, { method: 'POST', body: JSON.stringify(p) }),
  pouzitPreset: (id: string, presetId: number) =>
    volat<{ verze: number }>(`/api/stul?id=${id}&akce=pouzitPreset`, { method: 'POST', body: JSON.stringify({ id: presetId }) }),
  smazatPreset: (id: string, presetId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&preset=${presetId}`, { method: 'DELETE' }),
  nahratHandout: (id: string, data: Blob, nazev: string) =>
    volat<Handout>(`/api/upload?id=${id}&druh=handout&nazev=${encodeURIComponent(nazev)}`, {
      method: 'POST',
      body: data,
      headers: { 'content-type': data.type || 'image/jpeg' },
    }),
  upravitHandout: (id: string, handoutId: number, zmena: { nazev?: string; text?: string }) =>
    volat<{ ok: true }>(`/api/stul?id=${id}&akce=handout`, { method: 'POST', body: JSON.stringify({ id: handoutId, ...zmena }) }),
  smazatHandout: (id: string, handoutId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&handout=${handoutId}`, { method: 'DELETE' }),
  denik: (id: string) => volat<ZaznamDeniku[]>(`/api/stul?id=${id}&denik`),
  zapsatDenik: (id: string, text: string, typ = 'poznamka', data: Record<string, unknown> = {}) =>
    volat<{ ok: true }>(`/api/stul?id=${id}&akce=denik`, { method: 'POST', body: JSON.stringify({ text, typ, data }) }),
  smazatZaznamDeniku: (id: string, zaznamId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&denik=${zaznamId}`, { method: 'DELETE' }),
  /** URL zálohy ke stažení (GET vrací JSON se Content-Disposition). S PINem stáhni přes fetch + Blob. */
  zaloha: (id: string) => volat<unknown>(`/api/export?id=${id}`),
  obnovitZalohu: (data: unknown) => volat<{ id: string; kampan?: string | null; kampanNazev?: string | null }>(`/api/export`, { method: 'POST', body: JSON.stringify(data) }),

  /* ---------------------------------------------------------------- pohled hráčů (bez PINu) */
  /** k = tajný klíč z osobního odkazu hráče (?k=…) */
  pohybHrace: (mapaId: number, tokenId: string, x: number, y: number, k: string, trasa?: [number, number][]) =>
    volat<{ ok: true; ujito?: number | null; zbyva?: number }>(`/api/mapa?id=${mapaId}&akce=pohybHrace`, { method: 'POST', body: JSON.stringify(trasa ? { tokenId, x, y, k, trasa } : { tokenId, x, y, k }) }),
  hodHrace: (id: string, k: string, hod: { vzorec: string; vysledky: number[]; modifikator: number; soucet: number; popis: string }) =>
    volat<{ id: number }>(`/api/stul?id=${id}&akce=hodHrace`, { method: 'POST', body: JSON.stringify({ ...hod, k }) }),
  /** Hráč si upraví HP své postavy (záporné = zásah). */
  hpHrace: (mapaId: number, tokenId: string, zmena: number, k: string) =>
    volat<{ hp: number }>(`/api/mapa?id=${mapaId}&akce=hpHrace`, { method: 'POST', body: JSON.stringify({ tokenId, zmena, k }) }),
  /** Kdo jsem (podle klíče z odkazu) – bez PINu. */
  hracPodleKlice: (k: string) => volat<HracVerejny & { stulId: string }>(`/api/hraci?k=${encodeURIComponent(k)}`),
  hraci: (id: string) => volat<Ucastnik[]>(`/api/hraci?stul=${id}`),
  ulozitHrace: (id: string, h: { id?: number; jmeno: string; postava: string; email: string; barva?: string; portret?: string | null; zeton?: string | null }) =>
    volat<{ id: number }>(`/api/hraci?stul=${id}`, { method: 'POST', body: JSON.stringify(h) }),
  smazatHrace: (id: string, hracId: number) => volat<{ ok: true }>(`/api/hraci?stul=${id}&ucastnik=${hracId}`, { method: 'DELETE' }),
  /** Rozešle osobní odkazy e-mailem (všem s e-mailem, nebo jen vybraným ids). */
  pozvatHrace: (id: string, ids?: number[]) =>
    volat<{ odeslano: number; vysledky: { id: number; ok: boolean; chyba?: string }[] }>(`/api/hraci?stul=${id}&akce=pozvat`, {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  novyOdkazHrace: (id: string, hracId: number) =>
    volat<{ ok: true }>(`/api/hraci?stul=${id}&akce=novyKlic`, { method: 'POST', body: JSON.stringify({ id: hracId }) }),

  /* ---------------------------------------------------------------- NPC, cut-scény, statistiky */
  ulozitNpc: (id: string, n: Omit<Npc, 'id' | 'poradi'> & { id?: number }) =>
    volat<{ id: number }>(`/api/stul?id=${id}&akce=npc`, { method: 'POST', body: JSON.stringify(n) }),
  smazatNpc: (id: string, npcId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&npc=${npcId}`, { method: 'DELETE' }),
  ulozitCutscenu: (id: string, c: Omit<Cutscena, 'id' | 'poradi'> & { id?: number }) =>
    volat<{ id: number }>(`/api/stul?id=${id}&akce=cutscena`, { method: 'POST', body: JSON.stringify(c) }),
  smazatCutscenu: (id: string, cutscenaId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&cutscena=${cutscenaId}`, { method: 'DELETE' }),
  statistiky: (id: string) => volat<Statistiky>(`/api/stul?id=${id}&statistiky`),

  /* ---------------------------------------------------------------- krok 6 (PJ) */
  ulozitZahadu: (id: string, z: Omit<Zahada, 'id' | 'poradi'> & { id?: number }) =>
    volat<{ id: number }>(`/api/stul?id=${id}&akce=zahada`, { method: 'POST', body: JSON.stringify(z) }),
  ulozitScenar: (id: string, s: { id?: number; nazev: string; kroky: import('./types').KrokScenare[] }) =>
    volat<{ id: number }>(`/api/stul?id=${id}&akce=scenar`, { method: 'POST', body: JSON.stringify(s), headers: { 'content-type': 'application/json' } }),
  smazatScenar: (id: string, scenarId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&scenar=${scenarId}`, { method: 'DELETE' }),
  smazatZahadu: (id: string, zahadaId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&zahada=${zahadaId}`, { method: 'DELETE' }),
  ulozitSadu: (id: string, s: Omit<SadaNepratel, 'id'> & { id?: number }) =>
    volat<{ id: number }>(`/api/stul?id=${id}&akce=sada`, { method: 'POST', body: JSON.stringify(s) }),
  smazatSadu: (id: string, sadaId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&sada=${sadaId}`, { method: 'DELETE' }),
  /** Celá nástěnka pro PJ (s PINem); `verejna` = jen veřejné karty (TV). */
  nastenka: (id: string, verejna = false) => volat<Nastenka>(`/api/stul?id=${id}&nastenka${verejna ? '&verejna' : ''}`),
  ulozitNastenku: (id: string, n: Pick<Nastenka, 'karty' | 'nite'>) =>
    volat<{ verze: number }>(`/api/stul?id=${id}&akce=nastenka`, { method: 'POST', body: JSON.stringify(n) }),
  poslatZpravu: (id: string, hracId: number, text: string) =>
    volat<{ id: number }>(`/api/stul?id=${id}&akce=zprava`, { method: 'POST', body: JSON.stringify({ hracId, text }) }),
  zpravyPj: (id: string) => volat<ZpravaHraci[]>(`/api/stul?id=${id}&zpravy`),
  zapiskyPj: (id: string) => volat<Zapisek[]>(`/api/stul?id=${id}&zapisky`),
  zapisekPj: (id: string, text: string) => volat<{ id: number }>(`/api/stul?id=${id}&akce=zapisek`, { method: 'POST', body: JSON.stringify({ text }) }),
  smazatZapisek: (id: string, zapisekId: number) => volat<{ ok: true }>(`/api/stul?id=${id}&zapisek=${zapisekId}`, { method: 'DELETE' }),
  /** PJ upraví hráči bonusy pro tajné hody, portrét, citát a popis vizitky. */
  upravitHrace: (id: string, hracId: number, zmena: { bonusy?: Record<string, number>; portret?: string | null; zeton?: string | null; citat?: string; popis?: string; jmeno: string; postava: string; email: string; barva?: string }) =>
    volat<{ id: number }>(`/api/hraci?stul=${id}`, { method: 'POST', body: JSON.stringify({ id: hracId, ...zmena }) }),
  kouzla: (q = '', filtr: { uroven?: number; klice?: string[] } = {}) =>
    volat<KouzloPrehled[]>(`/api/bestiar?kouzla&q=${encodeURIComponent(q)}${filtr.uroven != null ? `&uroven=${filtr.uroven}` : ''}${filtr.klice ? `&klice=${encodeURIComponent(filtr.klice.join(','))}` : ''}`),
  kouzlo: (klic: string) => volat<Kouzlo>(`/api/bestiar?kouzlo=${encodeURIComponent(klic)}`),

  /* ---------------------------------------------------------------- krok 6 (hráč s klíčem k) */
  hracZapisky: (k: string) => volat<Zapisek[]>(`/api/hraci?k=${encodeURIComponent(k)}&zapisky`),
  hracZpravy: (k: string) => volat<ZpravaHraci[]>(`/api/hraci?k=${encodeURIComponent(k)}&zpravy`),
  hracNapsatZapisek: (k: string, text: string) =>
    volat<{ id: number }>(`/api/hraci?k=${encodeURIComponent(k)}&akce=zapisek`, { method: 'POST', body: JSON.stringify({ text }) }),
  hracPrecteno: (k: string) => volat<{ ok: true }>(`/api/hraci?k=${encodeURIComponent(k)}&akce=precteno`, { method: 'POST', body: '{}' }),
  hracProfil: (k: string, p: { portret?: string | null; citat?: string; popis?: string; kouzla?: string[]; /** rychlost chůze ve stopách, null = výchozí 30 */ rychlost?: number | null }) =>
    volat<{ ok: true }>(`/api/hraci?k=${encodeURIComponent(k)}&akce=profil`, { method: 'POST', body: JSON.stringify(p) }),
  hracIniciativa: (k: string, hodnota: number) =>
    volat<{ ok: true }>(`/api/hraci?k=${encodeURIComponent(k)}&akce=iniciativa`, { method: 'POST', body: JSON.stringify({ hodnota }) }),
  hracSeslatKouzlo: (k: string, klic: string) =>
    volat<{ ok: true }>(`/api/hraci?k=${encodeURIComponent(k)}&akce=kouzlo`, { method: 'POST', body: JSON.stringify({ klic }) }),

  nahratZvuk: (id: string, data: Blob, nazev: string) =>
    volat<Zvuk>(`/api/upload?id=${id}&druh=zvuk&nazev=${encodeURIComponent(nazev)}`, {
      method: 'POST',
      body: data,
      headers: { 'content-type': data.type || 'audio/mpeg' },
    }),
};

/**
 * Hook-free smyčka dotazování. Volá onZmena při nové verzi stolu a onUdalost pro každou novou událost.
 * Vrací funkci pro zastavení.
 */
export function spustitPolling(
  id: string,
  opts: {
    interval: number;
    onZmena: (stul: Stul) => void;
    onUdalost?: (u: PollOdpoved['udalosti'][number]) => void;
    onChyba?: (e: unknown) => void;
    onSpojeni?: (ok: boolean) => void;
  },
) {
  let verze = -1;
  let posledni = -1;
  let bezi = true;
  /** právě běží dotaz – další obnovit() se jen poznamená (souběžné dotazy by mohly vrátit starší stav až po novějším) */
  let probiha = false;
  let znovu = false;
  let vynutitPristi = false;
  let casovac: ReturnType<typeof setTimeout> | undefined;
  const ctrl = new AbortController();

  const kolo = async () => {
    if (!bezi) return;
    if (probiha) {
      znovu = true;
      return;
    }
    probiha = true;
    clearTimeout(casovac);
    const vynuceno = vynutitPristi;
    vynutitPristi = false;
    try {
      const r = await api.poll(id, vynuceno ? -1 : verze, posledni, ctrl.signal);
      opts.onSpojeni?.(true);
      // verze jen roste – starší odpověď nikdy nepřepíše novější stav
      if (r.stul && (r.verze > verze || (vynuceno && r.verze >= verze))) {
        verze = r.verze;
        opts.onZmena(r.stul);
      }
      if (posledni >= 0) for (const u of r.udalosti) if (u.id > posledni) opts.onUdalost?.(u);
      posledni = Math.max(posledni, r.posledni, ...r.udalosti.map((u) => u.id));
    } catch (e) {
      probiha = false;
      if (!bezi) return;
      opts.onSpojeni?.(false);
      opts.onChyba?.(e);
    }
    probiha = false;
    if (!bezi) return;
    if (znovu) {
      znovu = false;
      void kolo();
      return;
    }
    casovac = setTimeout(kolo, document.hidden ? Math.max(opts.interval, 3000) : opts.interval);
  };
  kolo();

  return {
    zastavit() {
      bezi = false;
      clearTimeout(casovac);
      ctrl.abort();
    },
    /** Po vlastní změně si hned řekni o novou verzi. `vynutit` = načti celý stůl, i když se verze nezměnila. */
    obnovit(vynutit = false) {
      if (vynutit) vynutitPristi = true;
      void kolo();
    },
    /** Verze, kterou má klient ze serveru (-1 = zatím žádnou). */
    verze: () => verze,
  };
}

export function odkazTv(id: string) {
  return `${location.origin}/tv/${id}`;
}
export function odkazOvladac(id: string) {
  return `${location.origin}/ovladac/${id}`;
}
export function odkazHrace(id: string) {
  return `${location.origin}/hrac/${id}`;
}
export function odkazMapy(id: string, mapaId?: number) {
  return `${location.origin}/mapa/${id}${mapaId ? `/${mapaId}` : ''}`;
}

/* ---------------------------------------------------------------- knihovna: stránkování, fasety, oblíbené */
export interface FiltrKnihovny {
  druh?: DruhKnihovny;
  q?: string;
  stitek?: string | null;
  zdroj?: string | null;
  oblibene?: boolean;
  razeni?: 'nazev' | 'nove' | 'oblibene' | 'pouzite';
}
export type PolozkaKn = PolozkaKnihovny & { oblibena: boolean; kategorie: string[]; pouzitoKdy: string | null };
export interface FasetyKnihovny {
  celkem: number;
  stitky: { nazev: string; pocet: number }[];
  zdroje: { nazev: string; pocet: number }[];
  druhy: { druh: DruhKnihovny; pocet: number }[];
}
function dotazKnihovny(f: FiltrKnihovny) {
  const p = new URLSearchParams();
  if (f.druh) p.set('druh', f.druh);
  if (f.q) p.set('q', f.q);
  if (f.stitek) p.set('stitek', f.stitek);
  if (f.zdroj) p.set('zdroj', f.zdroj);
  if (f.oblibene) p.set('oblibene', '1');
  if (f.razeni) p.set('razeni', f.razeni);
  return p;
}
/** Stránkovaný výpis knihovny (`celkem` = počet odpovídajících filtru). */
export function knihovnaStrana(f: FiltrKnihovny, offset = 0, limit = 60) {
  const p = dotazKnihovny(f);
  p.set('limit', String(limit));
  p.set('offset', String(offset));
  return volat<{ polozky: PolozkaKn[]; celkem: number }>(`/api/knihovna?${p}`);
}
/** Počty štítků a autorů pro chipy (podle aktuálního filtru). */
export function knihovnaFasety(f: FiltrKnihovny) {
  const p = dotazKnihovny(f);
  p.set('fasety', '1');
  return volat<FasetyKnihovny>(`/api/knihovna?${p}`);
}
/** Přepne (nebo nastaví) hvězdičku u položky. */
export function knihovnaOblibena(polozka: number, oblibena?: boolean) {
  return volat<{ id: number; oblibena: boolean }>(`/api/knihovna?akce=oblibena`, { method: 'POST', body: JSON.stringify({ polozka, oblibena }) });
}
/** Označí položku jako naposledy použitou (pro hudbu a ambience, které se pouští mimo API knihovny). */
export function knihovnaPouzito(polozka: number) {
  return volat<{ ok: true }>(`/api/knihovna?akce=pouzito`, { method: 'POST', body: JSON.stringify({ polozka }) });
}

/* ---------------------------------------------------------------- kampaně (družina putuje mezi dobrodružstvími) */
export const apiKampane = {
  seznam: () => volat<import('./types').KampanPrehled[]>('/api/kampane'),
  detail: (id: string) => volat<import('./types').KampanDetail>(`/api/kampane?id=${encodeURIComponent(id)}`),
  /** Společný deník kampaně (nejnovější první); `od` = kurzor z předchozí stránky, `vse` = i hody a kola. */
  denik: (id: string, f: { od?: string | null; stul?: string | null; vse?: boolean } = {}) => {
    const p = new URLSearchParams({ id, denik: '' });
    if (f.od) p.set('od', f.od);
    if (f.stul) p.set('stul', f.stul);
    if (f.vse) p.set('vse', '1');
    return volat<import('./types').StrankaKroniky>(`/api/kampane?${p}`);
  },
  ulozit: (k: { id?: string; nazev: string; popis?: string }) =>
    volat<{ id: string }>('/api/kampane', { method: 'POST', body: JSON.stringify(k) }),
  smazat: (id: string) => volat<{ ok: true }>(`/api/kampane?id=${encodeURIComponent(id)}`, { method: 'DELETE' }),
  pridat: (kampan: string, stul: string, pripojitHrace: boolean) =>
    volat<{ ok: true; aktivni: string | null }>('/api/kampane?akce=pridat', { method: 'POST', body: JSON.stringify({ kampan, stul, pripojitHrace }) }),
  odebrat: (kampan: string, stul: string) =>
    volat<{ ok: true; presunutoDo: string | null }>('/api/kampane?akce=odebrat', { method: 'POST', body: JSON.stringify({ kampan, stul }) }),
  /** Družina se přesouvá do dobrodružství `stul` (přenese se herní čas). */
  presunout: (kampan: string, stul: string) =>
    volat<{ ok: true; aktivni: string }>('/api/kampane?akce=aktivni', { method: 'POST', body: JSON.stringify({ kampan, stul }) }),
  prevzitNpc: (kampan: string, npc: number, cil: string) =>
    volat<{ id: number }>('/api/kampane?akce=prevzitNpc', { method: 'POST', body: JSON.stringify({ kampan, npc, do: cil }) }),
  prevzitNepratele: (kampan: string, ids: number[], cil: string) =>
    volat<{ pocet: number }>('/api/kampane?akce=prevzitNepratele', { method: 'POST', body: JSON.stringify({ kampan, ids, do: cil }) }),
  sidlo: (kampan: string) => volat<import('./types').OdpovedSidla>(`/api/kampane?id=${encodeURIComponent(kampan)}&sidlo`),
  zalozitSidlo: (kampan: string, nazev: string) =>
    volat<import('./types').OdpovedSidla>('/api/kampane?akce=zalozitSidlo', { method: 'POST', body: JSON.stringify({ kampan, nazev }) }),
  zmenitSidlo: (kampan: string, zmena: import('./sidlo/pravidla').AkceSidla) =>
    volat<import('./types').OdpovedSidla>('/api/kampane?akce=sidlo', { method: 'POST', body: JSON.stringify({ kampan, zmena }) }),
  /** Posune herní datum dobrodružství, kde je družina. */
  posunoutCas: (kampan: string, dnu: number) =>
    volat<import('./types').OdpovedSidla>('/api/kampane?akce=posunoutCas', { method: 'POST', body: JSON.stringify({ kampan, dnu }) }),
  /** Nové dobrodružství rovnou v kampani. */
  noveDobrodruzstvi: (kampanId: string, nazev: string) =>
    volat<{ id: string; nazev: string }>('/api/stoly', { method: 'POST', body: JSON.stringify({ nazev, kampanId }) }),
  /** Stáhne kroniku kampaně (.md) – přes fetch kvůli PINu. */
  async stahnoutKroniku(id: string) {
    const headers = new Headers();
    const pin = nacistPin();
    if (pin) headers.set('x-pin', pin);
    const res = await fetch(`/api/kampane?id=${encodeURIComponent(id)}&kronika`, { headers, cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) throw chybaZOdpovedi(await res.json().catch(() => /* odpověď bez JSON (např. chyba proxy), chybu určí stavový kód */ ({})), res.status);
    const nazev = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'kronika.md';
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nazev;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};

/* ---------------------------------------------------------------- účty Pánů jeskyně */
export interface UcetInfo {
  id: string;
  email: string;
  jmeno: string;
  overen: boolean;
  spravce: boolean;
  ulozenoBajtu: number;
  limitBajtu: number;
  maHeslo: boolean;
}
export interface Ja {
  prihlasen: boolean;
  /** jdou posílat e-maily (přihlášení odkazem, obnova hesla) */
  posta: boolean;
  ucet?: UcetInfo;
}
export interface RelaceUctu {
  id: string;
  vytvoreno: string;
  vyprsi: string;
  zarizeni: string;
  aktualni: boolean;
}
export interface Spoluvypravci {
  vlastnik: { id: string; jmeno: string; email: string } | null;
  spravci: { id: string; jmeno: string; email: string; overen: boolean; pridano: string }[];
  pozvanky: { email: string; vytvoreno: string }[];
  role: 'vlastnik' | 'spoluvypravec' | 'puvodni';
  ja: string | null;
}
const postUcet = <T,>(akce: string, telo: Record<string, unknown> = {}) =>
  volat<T>(`/api/ucet?akce=${akce}`, { method: 'POST', body: JSON.stringify(telo) });

export const apiUcet = {
  ja: () => volat<Ja>('/api/ucet?akce=ja'),
  registrace: (email: string, jmeno: string, heslo: string) => postUcet<{ ok: true; overeniOdeslano: boolean }>('registrace', { email, jmeno, heslo }),
  prihlaseni: (email: string, heslo: string) => postUcet<{ ok: true }>('prihlaseni', { email, heslo }),
  odkaz: (email: string) => postUcet<{ ok: true; zprava: string }>('odkaz', { email }),
  zapomenute: (email: string) => postUcet<{ ok: true; zprava: string }>('zapomenute', { email }),
  overitToken: (token: string) => postUcet<{ ok: true }>('overit', { token }),
  overitKod: (email: string, kod: string) => postUcet<{ ok: true }>('overit', { email, kod }),
  noveHesloTokenem: (token: string, nove: string) => postUcet<{ ok: true }>('zmenaHesla', { token, nove }),
  zmenaHesla: (stare: string, nove: string) => postUcet<{ ok: true }>('zmenaHesla', { stare, nove }),
  profil: (jmeno: string) => postUcet<{ ok: true }>('profil', { jmeno }),
  overeniZnovu: () => postUcet<{ ok: true; zprava: string }>('overeniZnovu'),
  odhlaseni: () => postUcet<{ ok: true }>('odhlaseni'),
  relace: () => volat<RelaceUctu[]>('/api/ucet?akce=relace'),
  odhlasitVsude: () => postUcet<{ ok: true }>('odhlasitVsude'),
  odhlasitRelaci: (id: string) => postUcet<{ ok: true }>('odhlasitRelaci', { id }),
  prepocitat: () => postUcet<{ ulozenoBajtu: number }>('prepocitat'),
  smazat: (email: string) => postUcet<{ ok: true; smazanoDobrodruzstvi: number }>('smazat', { email }),
  /** host bez e-mailu: potvrzení slovem SMAZAT */
  smazatHosta: (potvrzeni: string) => postUcet<{ ok: true; smazanoDobrodruzstvi: number }>('smazat', { potvrzeni }),
  bezVlastnika: () => volat<{ stoly: { id: string; nazev: string; upraveno: string; kampanId: string | null }[]; kampane: { id: string; nazev: string; upraveno: string }[] }>('/api/ucet?akce=bezVlastnika'),
  prevzit: (co: { stul?: string; kampan?: string }) => postUcet<{ ok: true }>('prevzit', co),
  spoluvypravci: (stul: string) => volat<Spoluvypravci>(`/api/stoly?spoluvypravci=${encodeURIComponent(stul)}`),
  pozvatSpoluvypravece: (stul: string, email: string) =>
    volat<{ ok: true; stav: 'pridan' | 'pozvan'; jmeno?: string; overen?: boolean; odeslano?: boolean }>('/api/stoly?akce=spoluvypravec', { method: 'POST', body: JSON.stringify({ stul, email }) }),
  odebratSpoluvypravece: (stul: string, ucet: string) =>
    volat<{ ok: true }>(`/api/stoly?id=${encodeURIComponent(stul)}&spoluvypravec=${encodeURIComponent(ucet)}`, { method: 'DELETE' }),
  zrusitPozvanku: (stul: string, email: string) =>
    volat<{ ok: true }>(`/api/stoly?id=${encodeURIComponent(stul)}&pozvanka=${encodeURIComponent(email)}`, { method: 'DELETE' }),
};

export function velikostText(b: number) {
  if (b < 1024 * 1024) return `${Math.max(0, Math.round(b / 1024))} kB`;
  if (b < 1024 * 1024 * 1024) return `${(b / 1048576).toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} MB`;
  return `${(b / 1073741824).toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} GB`;
}

/* ---------------------------------------------------------------- správa aplikace (jen správce) */
export const apiSprava = {
  prehled: (o: { q?: string; filtr?: string; razeni?: string; strana?: number; naStranu?: number } = {}) => {
    const p = new URLSearchParams({ akce: 'spravaPrehled' });
    for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== '') p.set(k, String(v));
    return volat<SpravaPrehled>(`/api/ucet?${p}`);
  },
  dobrodruzstvi: (ucet: string) => volat<SpravaDobrodruzstvi[]>(`/api/ucet?akce=spravaStul&ucet=${encodeURIComponent(ucet)}`),
  upravitUcet: (ucet: string, zmena: { limitBajtu?: number; blokovan?: boolean; overeniZnovu?: boolean; smazat?: boolean; potvrzeni?: string }) =>
    postUcet<{ ok: true; zprava?: string; smazanoDobrodruzstvi?: number }>('spravaUcet', { ucet, ...zmena }),
  prepocitatVse: () => postUcet<{ ok: true; uctu: number }>('spravaPrepocitat'),
  zpetnaVazba: (jenNevyrizene = false) => volat<ZpravaZpetneVazby[]>(`/api/ucet?akce=spravaZpetnaVazba${jenNevyrizene ? '&nevyrizene=1' : ''}`),
  vyriditZpravu: (id: number, vyrizeno: boolean) => postUcet<{ ok: true }>('spravaZpetnaVazba', { id, vyrizeno }),
  smazatZpravu: (id: number) => postUcet<{ ok: true }>('spravaZpetnaVazba', { id, smazat: true }),
};

/* ---------------------------------------------------------------- zpětná vazba (i bez přihlášení) */
export function poslatZpetnouVazbu(z: { typ: TypZpetneVazby; text: string; kontakt?: string; web?: string; kontext: Record<string, string> }) {
  return postUcet<{ ok: true; odeslano?: boolean }>('zpetnaVazba', z);
}

/* ---------------------------------------------------------------- zálohy dobrodružství v úložišti */
export const apiZalohy = {
  seznam: (stul: string) => volat<ZalohaDobrodruzstvi[]>(`/api/export?akce=zalohy&id=${encodeURIComponent(stul)}`),
  zalohovat: (stul: string, popis?: string) =>
    volat<{ ok: true; id: number; velikost: number; zalohy: ZalohaDobrodruzstvi[] }>(`/api/export?akce=zalohovat&id=${encodeURIComponent(stul)}`, { method: 'POST', body: JSON.stringify({ popis: popis ?? '' }) }),
  /** Líná automatická záloha (např. při otevření ovladače) – zálohuje, jen když je poslední starší než 24 h a něco se změnilo. */
  pojistka: (stul: string) => volat<{ ok: true; zalohovano: boolean }>(`/api/export?akce=pojistka&id=${encodeURIComponent(stul)}`, { method: 'POST', body: '{}' }),
  obnovit: (stul: string, zaloha: number) =>
    volat<{ id: string; kampan?: string | null; kampanNazev?: string | null }>(`/api/export?akce=obnovit&id=${encodeURIComponent(stul)}&zaloha=${zaloha}`, { method: 'POST', body: '{}' }),
  smazat: (stul: string, zaloha: number) => volat<{ ok: true }>(`/api/export?id=${encodeURIComponent(stul)}&zaloha=${zaloha}`, { method: 'DELETE' }),
  /** Stáhne uloženou zálohu jako soubor (přes fetch kvůli PINu u původních dobrodružství). */
  async stahnout(stul: string, zaloha: number) {
    const headers = new Headers();
    const pin = nacistPin();
    if (pin) headers.set('x-pin', pin);
    const res = await fetch(`/api/export?akce=stahnout&id=${encodeURIComponent(stul)}&zaloha=${zaloha}`, { headers, cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) throw chybaZOdpovedi(await res.json().catch(() => /* odpověď bez JSON (např. chyba proxy), chybu určí stavový kód */ ({})), res.status);
    const nazev = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || 'zaloha.json';
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = nazev;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },
};

/** Ukázkové dobrodružství (hotové z knihovny): POST /api/stoly?akce=ukazka. Když už existuje, vrací 409. */
export const apiUkazka = {
  vytvorit: () => volat<{ id: string; nazev: string }>('/api/stoly?akce=ukazka', { method: 'POST', body: JSON.stringify({}) }),
};

/** Zkoušení bez registrace: POST /api/stoly?akce=host (host s ukázkou a cookie relace); GET /api/stoly?host → { host, konec }. */
export const apiHost = {
  vstoupit: () => volat<{ id: string; nazev?: string; host?: boolean; existuje?: boolean }>('/api/stoly?akce=host', { method: 'POST', body: JSON.stringify({}) }),
  stav: () => volat<{ host: boolean; konec: string | null }>('/api/stoly?host'),
};
