import { randomBytes } from 'node:crypto';
import { cookieRelace, DELKA_RELACE_S, ipAdresa, nahledYoutube, nahodneId, prekrocenLimit, sha256, smazatDobrodruzstvi, sql, ucetZPozadavku, youtubeId } from './_lib.js';
import type { Ucet } from './_lib.js';
import predloha from '../data/ukazka.js';
import type { Dynamika, KrokScenare, Mrizka, Preset, Statblok, Stav, Token } from '../src/types.js';
import { vychoziDoplnky, vychoziDynamika, vychoziMrizka, vychoziStav } from '../src/types.js';

/**
 * Ukázkové dobrodružství pro nové vypravěče (jen na serveru). Předloha je v data/ukazka.json; všechna média se berou
 * ze sdílené knihovny podle adresy a jen se na ně odkazuje (nic se nenahrává ani nekopíruje, kvóta úložiště se nemění).
 * Položka, která v knihovně chybí, se vynechá (scéna, hudba…), takže ukázka vzniká i po úpravě knihovny.
 */

interface Predloha {
  nazev: string;
  /** hráčské telefony v ukázce rovnou zapnuté (stav.hraci) */
  hraci?: { zapnuto: boolean; pohybZetonu: boolean; kostky: boolean };
  knihovna: Record<string, string>;
  sceny: { k: string; nazev: string; zdroj: string }[];
  mapa: { k: string; nazev: string; zdroj: string; pohled: { x: number; y: number; sirka: number; vyska: number } };
  nepratele: { k: string; bestie: string; nazev: string; obrazek: string; poznamky: string }[];
  zetonyNaMape: { nepritel: string; bunka: [number, number] }[];
  druzina?: { jmeno: string; postava: string; barva: string; zeton: string; popis: string; bunka: [number, number] }[];
  sadyNepratel: { nazev: string; polozky: { nepritel: string; pocet: number }[] }[];
  npc: { k: string; jmeno: string; obrazek: string; vztah: string; popis: string; poznamky: string }[];
  zahady: { nazev: string; typ: 'past' | 'hadanka'; zadani: string; napovedy: string[]; reseni: string; poznamky: string }[];
  cutsceny: { nazev: string; ikona: string; kroky: Record<string, unknown>[] }[];
  presety: { nazev: string; ikona: string; data: Record<string, unknown> }[];
  scenar: {
    nazev: string;
    kroky: {
      nazev: string;
      poznamka: string;
      minuty?: number;
      npc?: string;
      zahada?: string;
      cutscena?: string;
      sadaNepratel?: string;
      stav: Record<string, unknown>;
    }[];
  };
}

interface PolozkaKnihovny {
  id: number;
  druh: string;
  nazev: string;
  url: string;
  mrizka: number | null;
  data: { sirka?: number; vyska?: number } | null;
}

const P = predloha as unknown as Predloha;

/** Dobrodružství nejde založit: účet už ukázku má, nebo host vyčerpal počet dobrodružství. */
export class NelzeZalozit extends Error {
  constructor(public duvod: 'ukazka' | 'limitHosta') {
    super(duvod);
  }
}

/**
 * Založí dobrodružství účtu. Limity (jedna ukázka na účet, MAX_STOLU_HOSTA u hosta) se ověřují při zápisu pod zámkem
 * řádku účtu, takže je souběžné požadavky nepřelezou. false = zápis limit nepustil.
 */
export async function vlozitStul(
  db: ReturnType<typeof sql>,
  s: { id: string; nazev: string; vlastnik: string; kampanId?: string | null; ukazka?: boolean; hlidatHosta: boolean },
): Promise<boolean> {
  const [, vlozeno] = await db.transaction([
    db`SELECT 1 FROM ucty WHERE id = ${s.vlastnik} FOR UPDATE`,
    db`INSERT INTO stoly (id, nazev, stav, kampan_id, vlastnik, ukazka)
      SELECT ${s.id}::text, ${s.nazev}::text, ${JSON.stringify(vychoziStav)}::jsonb, ${s.kampanId ?? null}::text, ${s.vlastnik}::text, ${s.ukazka ?? false}::boolean
      WHERE (NOT ${s.ukazka ?? false}::boolean OR NOT EXISTS (SELECT 1 FROM stoly WHERE vlastnik = ${s.vlastnik} AND ukazka))
        AND (NOT ${s.hlidatHosta}::boolean OR NOT EXISTS (SELECT 1 FROM ucty WHERE id = ${s.vlastnik} AND host)
          OR (SELECT count(*) FROM stoly WHERE vlastnik = ${s.vlastnik}) < ${MAX_STOLU_HOSTA}::int)
      RETURNING id`,
  ], { isolationLevel: 'ReadCommitted' });
  return vlozeno.length > 0;
}

/** Vytvoří ukázku jako nové dobrodružství účtu. Vrací id nového dobrodružství. Když limit zápis nepustí, vyhodí NelzeZalozit. */
export async function vytvoritUkazku(ucetId: string, hlidatHosta = false): Promise<{ id: string; nazev: string }> {
  const db = sql();
  const id = nahodneId();
  // knihovna: jeden dotaz na všechny adresy z předlohy
  const adresy = [...new Set(Object.values(P.knihovna))];
  const rows = (await db`SELECT id, druh, nazev, url, mrizka, data FROM knihovna WHERE url = ANY(${adresy}::text[]) AND NOT skryta`) as PolozkaKnihovny[];
  const poUrl = new Map<string, PolozkaKnihovny>();
  for (const r of rows) if (!poUrl.has(r.url)) poUrl.set(r.url, r);
  /** položka knihovny podle klíče z předlohy (null = v knihovně není) */
  const lib = (klic: string | null | undefined) => (klic && P.knihovna[klic] ? poUrl.get(P.knihovna[klic]) ?? null : null);
  /** adresa k přehrání / zobrazení (jen když položka v knihovně existuje) */
  const adresa = (klic: string | null | undefined) => lib(klic)?.url ?? null;
  for (const [klic, url] of Object.entries(P.knihovna)) if (!poUrl.has(url)) console.warn(`Ukázka: položka knihovny „${klic}“ chybí (${url})`);

  if (!(await vlozitStul(db, { id, nazev: P.nazev, vlastnik: ucetId, ukazka: true, hlidatHosta }))) {
    throw new NelzeZalozit((await ukazkaUctu(ucetId)) ? 'ukazka' : 'limitHosta');
  }
  try {
    /* ---------- scény (YouTube jako animované, obrázky jako odkaz na knihovnu) */
    const scenaId = new Map<string, number>();
    let poradi = 0;
    for (const s of P.sceny) {
      const p = lib(s.zdroj);
      if (!p) continue;
      const yt = p.druh === 'animovana' ? youtubeId(p.url) : null;
      const r = yt
        ? ((await db`INSERT INTO sceny (stul_id, klic, url, nazev, poradi, typ, youtube_id, sirka, vyska)
            VALUES (${id}, '', ${nahledYoutube(yt)}, ${s.nazev}, ${poradi}, 'youtube', ${yt}, 1920, 1080) RETURNING id`) as { id: number }[])
        : ((await db`INSERT INTO sceny (stul_id, klic, url, nazev, poradi, typ, sirka, vyska)
            VALUES (${id}, '', ${p.url}, ${s.nazev}, ${poradi}, 'obrazek', ${p.data?.sirka ?? null}, ${p.data?.vyska ?? null}) RETURNING id`) as { id: number }[]);
      scenaId.set(s.k, Number(r[0].id));
      poradi++;
    }

    /* ---------- nepřátelé z bestiáře SRD 5.2 */
    const nepritelId = new Map<string, number>();
    const nepritelStaty = new Map<string, Statblok>();
    const nepritelObr = new Map<string, string | null>();
    const bestie = (await db`SELECT klic, staty FROM bestiar WHERE klic = ANY(${P.nepratele.map((n) => n.bestie)}::text[])`) as { klic: string; staty: Statblok }[];
    for (const n of P.nepratele) {
      const b = bestie.find((x) => x.klic === n.bestie);
      if (!b) {
        console.warn(`Ukázka: nestvůra ${n.bestie} chybí v bestiáři`);
        continue;
      }
      const staty = { ...b.staty, nazev: n.nazev };
      const obrazek = adresa(n.obrazek);
      const r = (await db`INSERT INTO nepratele (stul_id, nazev, zaklad, uprava, staty, obrazek, kategorie, poznamky)
        VALUES (${id}, ${n.nazev}, ${n.bestie}, 'zaklad', ${JSON.stringify(staty)}::jsonb, ${obrazek}, 'nepritel', ${n.poznamky}) RETURNING id`) as { id: number }[];
      nepritelId.set(n.k, Number(r[0].id));
      nepritelStaty.set(n.k, staty);
      nepritelObr.set(n.k, obrazek);
    }

    /* ---------- bojová mapa se skrytými žetony nepřátel */
    let mapaId: number | null = null;
    const mp = lib(P.mapa.zdroj);
    if (mp) {
      const grid = mp.mrizka && mp.mrizka > 0 ? mp.mrizka : vychoziMrizka.velikost;
      const podklad = { typ: 'obrazek', url: mp.url, sirka: mp.data?.sirka ?? 5000, vyska: mp.data?.vyska ?? 3000 };
      const mrizka: Mrizka = { ...vychoziMrizka, zapnuta: true, velikost: grid };
      const pocty = new Map<string, number>();
      const tokeny: Token[] = [];
      for (const z of P.zetonyNaMape) {
        const st = nepritelStaty.get(z.nepritel);
        if (!st) continue;
        const cislo = (pocty.get(z.nepritel) ?? 0) + 1;
        pocty.set(z.nepritel, cislo);
        const velka = String(st.velikost).toLowerCase().startsWith('velk');
        tokeny.push({
          id: crypto.randomUUID(),
          nazev: `${st.nazev} ${cislo}`,
          obrazek: nepritelObr.get(z.nepritel) ?? null,
          barva: '#dc2626',
          kategorie: 'nepritel',
          x: Math.round(z.bunka[0] * grid * 10) / 10,
          y: Math.round(z.bunka[1] * grid * 10) / 10,
          velikost: velka ? 2 : 1,
          skryty: true,
          mrtvy: false,
          hp: st.hp,
          hpMax: st.hp,
          hpVerejne: false,
          stavy: [],
          nepritelId: nepritelId.get(z.nepritel) ?? null,
          ac: st.ac,
        });
      }
      // ukázková družina: hráči s připravenými žetony, viditelní na mapě a přiřazení hráčům
      for (const h of P.druzina ?? []) {
        const obr = lib(h.zeton)?.url ?? null;
        const u = (await db`INSERT INTO ucastnici (stul_id, jmeno, postava, email, klic, barva, portret, zeton, popis)
          VALUES (${id}, ${h.jmeno}, ${h.postava}, '', ${crypto.randomUUID().replace(/-/g, '')}, ${h.barva}, ${obr}, ${obr}, ${h.popis}) RETURNING id`) as { id: number }[];
        tokeny.push({
          id: crypto.randomUUID(),
          nazev: h.postava.split(',')[0],
          obrazek: obr,
          barva: h.barva,
          kategorie: 'hrac',
          x: Math.round(h.bunka[0] * grid * 10) / 10,
          y: Math.round(h.bunka[1] * grid * 10) / 10,
          velikost: 1,
          skryty: false,
          mrtvy: false,
          hp: 12,
          hpMax: 12,
          hpVerejne: true,
          stavy: [],
          nepritelId: null,
          hrac: String(u[0].id),
        } as Token);
      }
      const mlha = { zapnuta: false, tahy: [] };
      const dynamika: Dynamika = { ...vychoziDynamika };
      const r = (await db`INSERT INTO mapy (stul_id, nazev, podklad, mrizka, mlha, tokeny, pohled, steny, dynamika, doplnky)
        VALUES (${id}, ${P.mapa.nazev}, ${JSON.stringify(podklad)}::jsonb, ${JSON.stringify(mrizka)}::jsonb, ${JSON.stringify(mlha)}::jsonb,
          ${JSON.stringify(tokeny)}::jsonb, ${JSON.stringify(P.mapa.pohled)}::jsonb, '[]'::jsonb, ${JSON.stringify(dynamika)}::jsonb, ${JSON.stringify(vychoziDoplnky)}::jsonb)
        RETURNING id`) as { id: number }[];
      mapaId = Number(r[0].id);
    }

    /* ---------- sady nepřátel */
    const sadaId = new Map<string, number>();
    for (const sada of P.sadyNepratel) {
      const polozky = sada.polozky.filter((p) => nepritelId.has(p.nepritel)).map((p) => ({ nepritelId: nepritelId.get(p.nepritel)!, pocet: p.pocet }));
      if (!polozky.length) continue;
      const r = (await db`INSERT INTO sady_nepratel (stul_id, nazev, polozky) VALUES (${id}, ${sada.nazev}, ${JSON.stringify(polozky)}::jsonb) RETURNING id`) as { id: number }[];
      sadaId.set(sada.nazev, Number(r[0].id));
    }

    /* ---------- NPC, hádanky, cut-scény */
    const npcId = new Map<string, number>();
    let i = 0;
    for (const n of P.npc) {
      const r = (await db`INSERT INTO npc (stul_id, jmeno, obrazek, klic, popis, vztah, poznamky, poradi)
        VALUES (${id}, ${n.jmeno}, ${adresa(n.obrazek)}, '', ${n.popis}, ${n.vztah}, ${n.poznamky}, ${i++}) RETURNING id`) as { id: number }[];
      npcId.set(n.k, Number(r[0].id));
    }
    const zahadaId = new Map<string, number>();
    i = 0;
    for (const h of P.zahady) {
      const napovedy = h.napovedy.map((text) => ({ text, odhalena: false }));
      const r = (await db`INSERT INTO zahady (stul_id, nazev, typ, zadani, napovedy, reseni, obrazek, poznamky, poradi)
        VALUES (${id}, ${h.nazev}, ${h.typ}, ${h.zadani}, ${JSON.stringify(napovedy)}::jsonb, ${h.reseni}, NULL, ${h.poznamky}, ${i++}) RETURNING id`) as { id: number }[];
      zahadaId.set(h.nazev, Number(r[0].id));
    }
    const cutscenaId = new Map<string, number>();
    i = 0;
    for (const c of P.cutsceny) {
      const kroky = c.kroky.flatMap((k) => {
        if (k.typ !== 'video') return [k];
        const url = adresa(String(k.zdroj));
        const yt = url ? youtubeId(url) : null;
        if (!yt) return []; // klip z knihovny chybí → krok se vynechá
        const { zdroj: _z, ...zbytek } = k;
        return [{ ...zbytek, youtubeId: yt }];
      });
      const r = (await db`INSERT INTO cutsceny (stul_id, nazev, ikona, kroky, poradi) VALUES (${id}, ${c.nazev}, ${c.ikona}, ${JSON.stringify(kroky)}::jsonb, ${i++}) RETURNING id`) as { id: number }[];
      cutscenaId.set(c.nazev, Number(r[0].id));
    }

    /* ---------- presety a scénář: klíče z předlohy → id a adresy */
    const prevestStav = (d: Record<string, unknown>): Preset['data'] => {
      const o: Record<string, unknown> = { ...d };
      if (typeof o.scena === 'string') o.scena = scenaId.get(o.scena) ?? null;
      if (typeof o.mapa === 'string') o.mapa = mapaId;
      if (o.hudba && typeof o.hudba === 'object') {
        const h = o.hudba as Stav['hudba'];
        o.hudba = { ...h, zdroj: h.zdroj ? adresa(h.zdroj) ?? '' : '' };
        if (h.zdroj && !adresa(h.zdroj)) (o.hudba as Stav['hudba']).prehravat = false;
      }
      if (Array.isArray(o.ambience)) {
        o.ambience = (o.ambience as Stav['ambience']).flatMap((a) => {
          const u = adresa(a.zdroj);
          return u ? [{ ...a, zdroj: u }] : [];
        });
      }
      // scéna nebo mapa, které v knihovně chyběly, se z předvolby vyhodí (TV by ukazovala prázdno)
      if ('scena' in o && o.scena == null) delete o.scena;
      if ('mapa' in o && o.mapa == null) {
        delete o.mapa;
        if (o.rezim === 'mapa') delete o.rezim;
      }
      return o as Preset['data'];
    };

    i = 0;
    for (const p of P.presety) {
      await db`INSERT INTO presety (stul_id, nazev, ikona, data, poradi) VALUES (${id}, ${p.nazev}, ${p.ikona}, ${JSON.stringify(prevestStav(p.data))}::jsonb, ${i++})`;
    }

    const kroky: KrokScenare[] = P.scenar.kroky.map((k) => ({
      id: crypto.randomUUID(),
      nazev: k.nazev,
      poznamka: k.poznamka,
      stav: prevestStav(k.stav),
      npc: k.npc ? npcId.get(k.npc) ?? null : null,
      handout: null,
      cutscena: k.cutscena ? cutscenaId.get(k.cutscena) ?? null : null,
      cutscenaAuto: false,
      zahada: k.zahada ? zahadaId.get(k.zahada) ?? null : null,
      sadaNepratel: k.sadaNepratel ? sadaId.get(k.sadaNepratel) ?? null : null,
      minuty: k.minuty ?? null,
    }));
    await db`INSERT INTO scenare (stul_id, nazev, kroky, poradi) VALUES (${id}, ${P.scenar.nazev}, ${JSON.stringify(kroky)}::jsonb, 0)`;

    /* ---------- výchozí stav: první scéna na TV; scénář se spouští ručně (tlačítko Spustit) */
    const prvni = [...scenaId.values()][0] ?? null;
    const stav: Stav = { ...vychoziStav, scena: prvni, hraci: { ...vychoziStav.hraci, ...(P.hraci ?? { zapnuto: true }) } };
    await db`UPDATE stoly SET stav = ${JSON.stringify(stav)}::jsonb WHERE id = ${id}`;
    return { id, nazev: P.nazev };
  } catch (e) {
    // rozdělanou ukázku neponecháváme (nic z ní není v našem úložišti, mažou se jen řádky)
    await smazatDobrodruzstvi(id).catch((err) => console.error('Úklid rozdělané ukázky selhal', err));
    throw e;
  }
}


/* ================================================================ host: zkoušení bez registrace */

/** Hostovi smaže data po tolika dnech bez aktivity (poslední přihlášení nebo úprava jeho dobrodružství). */
export const DNI_HOSTA = 7;
/** Úložiště hosta (bajty). */
export const LIMIT_HOSTA = 50 * 1024 * 1024;
/** Host smí mít nejvýš ukázku a jedno vlastní dobrodružství. */
export const MAX_STOLU_HOSTA = 2;

/** Id ukázky účtu, nebo null. */
export async function ukazkaUctu(ucetId: string): Promise<string | null> {
  const r = (await sql()`SELECT id FROM stoly WHERE vlastnik = ${ucetId} AND ukazka LIMIT 1`) as { id: string }[];
  return r[0]?.id ?? null;
}

export async function jeHost(ucetId: string): Promise<boolean> {
  const r = (await sql()`SELECT host FROM ucty WHERE id = ${ucetId}`) as { host: boolean }[];
  return Boolean(r[0]?.host);
}

/** Kdy host zanikne (poslední aktivita + DNI_HOSTA). */
export async function konecHosta(ucetId: string): Promise<string | null> {
  const r = (await sql()`
    SELECT greatest(u.posledni_prihlaseni, u.vytvoreno, (SELECT max(s.upraveno) FROM stoly s WHERE s.vlastnik = u.id)) + make_interval(days => ${DNI_HOSTA}) AS konec
    FROM ucty u WHERE u.id = ${ucetId} AND u.host`) as { konec: string }[];
  return r[0]?.konec ? new Date(r[0].konec).toISOString() : null;
}

/**
 * Smaže prošlé hosty (bez aktivity déle než DNI_HOSTA) i s jejich dobrodružstvími a soubory.
 * Volá se líně při vzniku hosta, hodí se i pro noční cron. Vrací počet smazaných hostů.
 */
export async function smazatProsleHosty(limit = 20): Promise<number> {
  const db = sql();
  const rows = (await db`
    SELECT u.id FROM ucty u
    WHERE u.host AND NOT u.spravce
      AND greatest(u.posledni_prihlaseni, u.vytvoreno, (SELECT max(s.upraveno) FROM stoly s WHERE s.vlastnik = u.id)) < now() - make_interval(days => ${DNI_HOSTA})
    ORDER BY u.vytvoreno LIMIT ${Math.max(1, Math.min(limit, 200))}`) as { id: string }[];
  let n = 0;
  for (const { id } of rows) {
    try {
      const stoly = (await db`SELECT id FROM stoly WHERE vlastnik = ${id}`) as { id: string }[];
      for (const s of stoly) await smazatDobrodruzstvi(s.id);
      await db`DELETE FROM kampane WHERE vlastnik = ${id}`;
      await db`DELETE FROM ucty WHERE id = ${id} AND host`; // relace a spoluvypravěči se smažou kaskádou
      n++;
    } catch (e) {
      console.error(`Smazání hosta ${id} se nepovedlo`, e);
    }
  }
  return n;
}

/**
 * POST /api/stoly?akce=host – zkoušení bez registrace. Přihlášený účet (i host) jen dostane svou ukázku
 * (vytvoří se, když chybí); jinak vznikne nový host s ukázkou a cookie relace.
 */
export async function hostVstup(req: Request, ucet: Ucet | null): Promise<Response> {
  const db = sql();
  const hlavicky = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  if (ucet) {
    const existujici = (id: string) => new Response(JSON.stringify({ id, existuje: true }), { headers: hlavicky });
    const ex = await ukazkaUctu(ucet.id);
    if (ex) return existujici(ex);
    try {
      return new Response(JSON.stringify(await vytvoritUkazku(ucet.id)), { headers: hlavicky });
    } catch (e) {
      // ukázku mezitím založil souběžný požadavek (dvojklik)
      const id = e instanceof NelzeZalozit ? await ukazkaUctu(ucet.id) : null;
      if (id) return existujici(id);
      throw e;
    }
  }
  if (await prekrocenLimit(`host:${ipAdresa(req)}`, 10, 3600)) {
    return new Response(JSON.stringify({ chyba: 'Z této sítě vzniklo za poslední hodinu příliš mnoho zkušebních účtů. Zkus to později, nebo si založ účet.' }), { status: 429, headers: hlavicky });
  }
  await smazatProsleHosty(20).catch((err) => { console.error('Mazání prošlých hostovských účtů selhalo', err); return 0; });
  const id = nahodneId(12);
  await db`INSERT INTO ucty (id, email, jmeno, heslo_hash, overen, limit_bajtu, host, posledni_prihlaseni)
    VALUES (${id}, ${`host-${id}@host.invalid`}, 'Host', NULL, false, ${LIMIT_HOSTA}, true, now())`;
  try {
    const novy = await vytvoritUkazku(id);
    const token = randomBytes(32).toString('base64url');
    await db`INSERT INTO relace (token_hash, ucet_id, vyprsi, zarizeni)
      VALUES (${sha256(token)}, ${id}, now() + make_interval(secs => ${DELKA_RELACE_S}), ${(req.headers.get('user-agent') || '').slice(0, 200)})`;
    return new Response(JSON.stringify({ ...novy, host: true }), { headers: { ...hlavicky, 'set-cookie': cookieRelace(req, token) } });
  } catch (e) {
    await db`DELETE FROM ucty WHERE id = ${id}`.catch((err) => console.error('Úklid nedokončeného hostovského účtu selhal', err));
    throw e;
  }
}

/** Ověří, že přihlášený účet není host (pro akce, které hostům nepatří: e-maily, pozvánky). */
export async function hostNesmi(ucetId: string | undefined | null): Promise<Response | null> {
  if (!ucetId || !(await jeHost(ucetId))) return null;
  return new Response(JSON.stringify({ chyba: 'E-maily a pozvánky jsou dostupné po registraci.', host: true }), { status: 403, headers: { 'content-type': 'application/json; charset=utf-8' } });
}
