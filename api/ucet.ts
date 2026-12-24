import { randomBytes, randomInt, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import {
  chyba, cookieRelace, DELKA_RELACE_S, ipAdresa, json, maBytSpravce, nahodneId, overitPuvod, parametr, prekrocenLimit,
  prepocitatVyuziti, sha256, smazatDobrodruzstvi, sql, ucetZPozadavku,
} from './_lib.js';
import type { Ucet } from './_lib.js';
import { emailHtml, postaNastavena, poslatEmail, prostyEmailHtml, zakladUrl } from './_posta.js';

const scrypt = promisify(scryptCb) as (heslo: string, sul: Buffer, delka: number, volby: { N: number; r: number; p: number; maxmem: number }) => Promise<Buffer>;
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const MIN_HESLO = 8;
const PATNACT_MINUT = 15 * 60;
const HODINA = 3600;
const OBECNE_ODESLANO = 'Pokud k tomuto e-mailu existuje účet, poslali jsme na něj zprávu. Podívejte se do schránky (i do spamu).';

/* ---------------------------------------------------------------- hesla */

async function hashHesla(heslo: string) {
  const sul = randomBytes(16);
  const h = await scrypt(heslo.normalize('NFKC'), sul, 64, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${sul.toString('base64')}$${h.toString('base64')}`;
}

/** Ověření hesla v konstantním čase; bez hashe (neexistující účet) se spočítá naprázdno, aby délka odpovědi nic neprozradila. */
async function overitHeslo(heslo: string, ulozeny: string | null): Promise<boolean> {
  const casti = (ulozeny ?? '').split('$');
  if (casti.length !== 6 || casti[0] !== 'scrypt') {
    await scrypt(heslo.normalize('NFKC'), randomBytes(16), 64, SCRYPT);
    return false;
  }
  const [, n, r, p, sul, hash] = casti;
  const ocekavany = Buffer.from(hash, 'base64');
  const h = await scrypt(heslo.normalize('NFKC'), Buffer.from(sul, 'base64'), ocekavany.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem });
  return h.length === ocekavany.length && timingSafeEqual(h, ocekavany);
}

/* ---------------------------------------------------------------- pomocné */

function normEmail(v: unknown) {
  const e = String(v ?? '').trim().toLowerCase().slice(0, 200);
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : '';
}

async function nacistTelo(req: Request): Promise<Record<string, unknown> | Response> {
  const typ = (req.headers.get('content-type') || '').toLowerCase();
  if (!typ.startsWith('application/json')) return chyba('Požadavek musí být JSON', 415);
  const t = await req.json().catch(() => /* neplatný JSON odmítne kontrola níže */ null);
  if (!t || typeof t !== 'object') return chyba('Neplatná data');
  return t as Record<string, unknown>;
}

function sCookie(data: unknown, cookieHodnota: string, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'set-cookie': cookieHodnota },
  });
}

/** Spoluvypravěčské pozvánky na ověřený e-mail se změní na přístup. */
async function prevestPozvanky(ucetId: string, email: string) {
  const db = sql();
  await db`INSERT INTO stul_spravci (stul_id, ucet_id)
    SELECT p.stul_id, ${ucetId} FROM stul_pozvanky p JOIN stoly s ON s.id = p.stul_id
    WHERE p.email = ${email} AND s.vlastnik IS DISTINCT FROM ${ucetId}
    ON CONFLICT DO NOTHING`;
  await db`DELETE FROM stul_pozvanky WHERE email = ${email}`;
}

/** Nová relace: náhodný 32bajtový token v HttpOnly cookie, v databázi jen jeho SHA-256. */
async function prihlasit(req: Request, ucetId: string, data: Record<string, unknown> = {}) {
  const db = sql();
  const b = (await db`SELECT blokovan FROM ucty WHERE id = ${ucetId}`) as { blokovan: boolean }[];
  if (b[0]?.blokovan) return chyba('Tento účet je zablokovaný. Pokud jde o omyl, napište správci aplikace.', 403);
  const token = randomBytes(32).toString('base64url');
  const zarizeni = (req.headers.get('user-agent') || '').slice(0, 200);
  await db`INSERT INTO relace (token_hash, ucet_id, vyprsi, zarizeni)
    VALUES (${sha256(token)}, ${ucetId}, now() + make_interval(secs => ${DELKA_RELACE_S}), ${zarizeni})`;
  const u = (await db`UPDATE ucty SET posledni_prihlaseni = now() WHERE id = ${ucetId} RETURNING email, overen`) as { email: string; overen: boolean }[];
  if (u[0] && maBytSpravce(u[0])) await db`UPDATE ucty SET spravce = true WHERE id = ${ucetId}`;
  if (u[0]?.overen) await prevestPozvanky(ucetId, u[0].email);
  if (Math.random() < 0.05) await db`DELETE FROM relace WHERE vyprsi < now()`;
  return sCookie({ ok: true, ...data }, cookieRelace(req, token));
}

async function novyKod(ucel: 'prihlaseni' | 'overeni' | 'heslo', ucetId: string, email: string, platnostS: number) {
  const token = randomBytes(32).toString('base64url');
  const kod = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const db = sql();
  await db`INSERT INTO ucet_kody (hash, ucet_id, email, ucel, vyprsi) VALUES (${sha256(token)}, ${ucetId}, ${email}, ${ucel}, now() + make_interval(secs => ${platnostS}))`;
  if (ucel === 'prihlaseni') {
    await db`INSERT INTO ucet_kody (hash, ucet_id, email, ucel, vyprsi) VALUES (${sha256(`kod:${email}:${kod}`)}, ${ucetId}, ${email}, ${ucel}, now() + make_interval(secs => ${platnostS}))`;
  }
  if (Math.random() < 0.05) await db`DELETE FROM ucet_kody WHERE vyprsi < now() - interval '1 day'`;
  return { token, kod };
}

async function poslatOvereni(req: Request, ucetId: string, email: string, jmeno: string) {
  const { token } = await novyKod('overeni', ucetId, email, 24 * HODINA);
  const url = `${zakladUrl(req)}/ucet?overit=${token}`;
  return poslatEmail({
    komu: email,
    predmet: 'Ověření e-mailu · DnD scéna',
    html: emailHtml({
      nadtitul: 'Účet Pána jeskyně',
      titul: 'Ověřte svůj e-mail',
      odstavce: [`Dobrý den${jmeno ? `, ${jmeno}` : ''},`, 'děkujeme za registraci v DnD scéně. Klepnutím na tlačítko potvrdíte, že e-mail patří vám. Odkaz platí 24 hodin.'],
      tlacitko: { text: 'Ověřit e-mail', url },
      pata: 'Pokud jste se neregistrovali, zprávu klidně smažte.',
    }),
    text: `Dobrý den${jmeno ? `, ${jmeno}` : ''},\n\npotvrďte prosím svůj e-mail pro DnD scénu (odkaz platí 24 hodin):\n${url}\n\nPokud jste se neregistrovali, zprávu smažte.`,
  });
}

/** Smaže účet i se všemi vlastními dobrodružstvími (a soubory) a vlastními kampaněmi. Vrací počet smazaných dobrodružství. */
async function smazatUcetUplne(ucetId: string) {
  const db = sql();
  const stoly = (await db`SELECT id FROM stoly WHERE vlastnik = ${ucetId}`) as { id: string }[];
  for (const s of stoly) await smazatDobrodruzstvi(s.id);
  const kampane = (await db`SELECT id FROM kampane WHERE vlastnik = ${ucetId}`) as { id: string }[];
  for (const k of kampane) {
    await db`UPDATE ucastnici SET kampan_id = NULL WHERE kampan_id = ${k.id}`;
    await db`UPDATE stoly SET kampan_id = NULL, verze = verze + 1 WHERE kampan_id = ${k.id}`;
    await db`DELETE FROM kampane WHERE id = ${k.id}`;
  }
  await db`DELETE FROM ucty WHERE id = ${ucetId}`;
  return stoly.length;
}

const jeSpravce = (u: Ucet) => u.spravce || maBytSpravce(u);
const TYPY_ZV: Record<string, string> = { chyba: 'Chyba', napad: 'Nápad', dotaz: 'Dotaz' };

/** Cesta stránky bez tajných parametrů (klíče hráčů k=, tokeny z e-mailů). */
function bezpecnaCesta(v: unknown) {
  const t = String(v ?? '').slice(0, 500);
  try {
    const u = new URL(t, 'https://x.invalid');
    for (const k of ['k', 'overit', 'heslo', 'token', 'pin']) u.searchParams.delete(k);
    const q = u.searchParams.toString();
    return (u.pathname + (q ? `?${q}` : '')).slice(0, 300);
  } catch { // neplatnou adresu do zpětné vazby neukládáme
    return '';
  }
}

function verejnyUcet(u: Omit<Ucet, 'relace'> & { maHeslo?: boolean }) {
  return {
    id: u.id,
    email: u.email,
    jmeno: u.jmeno,
    overen: u.overen,
    spravce: u.spravce || maBytSpravce(u),
    ulozenoBajtu: u.ulozenoBajtu,
    limitBajtu: u.limitBajtu,
    maHeslo: u.maHeslo ?? true,
  };
}

/* ---------------------------------------------------------------- GET */

/**
 * GET /api/ucet?akce=ja — přihlášený účet a využití úložiště ({ prihlasen: false } bez přihlášení).
 * GET /api/ucet?akce=relace — přihlášená zařízení.
 * GET /api/ucet?akce=bezVlastnika — (správce) původní dobrodružství a kampaně bez vlastníka.
 */
export async function GET(req: Request) {
  const akce = parametr(req, 'akce') || 'ja';
  const ucet = await ucetZPozadavku(req);
  if (akce === 'ja') {
    if (!ucet) return json({ prihlasen: false, posta: postaNastavena() });
    const h = (await sql()`SELECT heslo_hash IS NOT NULL AS "maHeslo" FROM ucty WHERE id = ${ucet.id}`) as { maHeslo: boolean }[];
    return json({ prihlasen: true, posta: postaNastavena(), ucet: verejnyUcet({ ...ucet, maHeslo: h[0]?.maHeslo }) });
  }
  if (!ucet) return json({ chyba: 'Nejste přihlášeni', prihlaseni: true }, 401);
  if (akce === 'relace') {
    const rows = (await sql()`SELECT token_hash AS hash, vytvoreno, vyprsi, zarizeni FROM relace WHERE ucet_id = ${ucet.id} AND vyprsi > now() ORDER BY vytvoreno DESC`) as { hash: string; vytvoreno: string; vyprsi: string; zarizeni: string }[];
    return json(rows.map((r) => ({ id: r.hash.slice(0, 12), vytvoreno: r.vytvoreno, vyprsi: r.vyprsi, zarizeni: r.zarizeni, aktualni: r.hash === ucet.relace })));
  }
  if (akce === 'bezVlastnika') {
    if (!(ucet.spravce || maBytSpravce(ucet))) return chyba('Tohle smí jen správce aplikace', 403);
    const db = sql();
    const [stoly, kampane] = await Promise.all([
      db`SELECT id, nazev, upraveno, kampan_id AS "kampanId" FROM stoly WHERE vlastnik IS NULL ORDER BY upraveno DESC`,
      db`SELECT id, nazev, upraveno FROM kampane WHERE vlastnik IS NULL ORDER BY upraveno DESC`,
    ]);
    return json({ stoly, kampane });
  }

  /* ---------- správa aplikace (jen správce) ---------- */
  if (akce.startsWith('sprava')) {
    if (!jeSpravce(ucet)) return chyba('Tohle smí jen správce aplikace', 403);
    const db = sql();
    if (akce === 'spravaPrehled') {
      const q = (parametr(req, 'q') || '').trim().toLowerCase().slice(0, 100).replace(/[\\%_]/g, (c) => `\\${c}`);
      const filtr = parametr(req, 'filtr') || '';
      const razeni = parametr(req, 'razeni') || 'vytvoreno';
      const strana = Math.max(0, Number(parametr(req, 'strana')) || 0);
      const naStranu = Math.min(100, Math.max(5, Number(parametr(req, 'naStranu')) || 25));
      const vzor = `%${q}%`;
      const [souhrn, ucty] = await Promise.all([
        db`SELECT
            (SELECT count(*) FROM ucty WHERE NOT host)::int AS ucty,
            (SELECT count(*) FROM ucty WHERE host)::int AS hoste,
            (SELECT count(*) FROM ucty WHERE overen AND NOT host)::int AS overeno,
            (SELECT count(*) FROM ucty WHERE blokovan)::int AS blokovano,
            (SELECT count(*) FROM stoly)::int AS dobrodruzstvi,
            (SELECT count(*) FROM stoly WHERE vlastnik IS NULL)::int AS "bezVlastnika",
            (SELECT count(*) FROM kampane)::int AS kampane,
            (SELECT coalesce(sum(ulozeno_bajtu), 0) FROM ucty)::bigint AS ulozeno,
            (SELECT count(*) FROM ucty WHERE NOT host AND vytvoreno > now() - interval '7 days')::int AS "registrace7",
            (SELECT count(*) FROM ucty WHERE NOT host AND vytvoreno > now() - interval '30 days')::int AS "registrace30",
            (SELECT count(*) FROM ucty WHERE host AND vytvoreno > now() - interval '7 days')::int AS "hoste7",
            (SELECT count(*) FROM relace WHERE vytvoreno > now() - interval '7 days')::int AS "prihlaseni7",
            (SELECT count(*) FROM ucty WHERE NOT host AND posledni_prihlaseni > now() - interval '7 days')::int AS "aktivni7",
            (SELECT count(*) FROM zalohy)::int AS zalohy,
            (SELECT coalesce(sum(velikost), 0) FROM zalohy)::bigint AS "zalohyBajtu",
            (SELECT count(*) FROM zpetna_vazba WHERE NOT vyrizeno)::int AS "zpetnaVazba"`,
        db`SELECT u.id, u.email, u.jmeno, u.vytvoreno, u.posledni_prihlaseni AS "posledniPrihlaseni", u.overen, u.blokovan, u.spravce, u.host,
            u.ulozeno_bajtu AS "ulozenoBajtu", u.limit_bajtu AS "limitBajtu",
            (SELECT count(*) FROM stoly s WHERE s.vlastnik = u.id)::int AS dobrodruzstvi,
            count(*) OVER ()::int AS celkem
          FROM ucty u
          WHERE (${q} = '' OR u.email LIKE ${vzor} OR lower(u.jmeno) LIKE ${vzor})
            AND (CASE WHEN ${filtr} = 'hoste' THEN u.host ELSE NOT u.host END)
            AND (${filtr} <> 'neovereni' OR NOT u.overen)
            AND (${filtr} <> 'blokovani' OR u.blokovan)
            AND (${filtr} <> 'nad80' OR u.ulozeno_bajtu >= u.limit_bajtu * 0.8)
          ORDER BY
            CASE WHEN ${razeni} = 'ulozeno' THEN u.ulozeno_bajtu END DESC NULLS LAST,
            CASE WHEN ${razeni} = 'prihlaseni' THEN u.posledni_prihlaseni END DESC NULLS LAST,
            u.vytvoreno DESC
          LIMIT ${naStranu} OFFSET ${strana * naStranu}`,
      ]);
      const radky = ucty as ({ celkem: number; ulozenoBajtu: number; limitBajtu: number } & Record<string, unknown>)[];
      const sh = (souhrn as Record<string, number | string>[])[0];
      return json({
        souhrn: { ...sh, ulozeno: Number(sh.ulozeno), zalohyBajtu: Number(sh.zalohyBajtu) },
        celkem: radky[0]?.celkem ?? 0,
        strana,
        naStranu,
        ucty: radky.map(({ celkem: _c, ...r }) => ({ ...r, ulozenoBajtu: Number(r.ulozenoBajtu), limitBajtu: Number(r.limitBajtu), ja: r.id === ucet.id })),
      });
    }
    if (akce === 'spravaStul') {
      const id = parametr(req, 'ucet') || '';
      const rows = await db`
        SELECT s.id, s.nazev, s.vytvoreno, s.upraveno, k.nazev AS kampan,
          (coalesce((SELECT sum(velikost) FROM sceny WHERE stul_id = s.id), 0)
            + coalesce((SELECT sum(velikost) FROM zvuky WHERE stul_id = s.id), 0)
            + coalesce((SELECT sum(velikost) FROM zetony WHERE stul_id = s.id), 0)
            + coalesce((SELECT sum(velikost) FROM handouty WHERE stul_id = s.id), 0)
            + coalesce((SELECT sum(coalesce((podklad->>'velikost')::bigint, 0)) FROM mapy WHERE stul_id = s.id), 0))::bigint AS bajtu,
          (SELECT count(*) FROM sceny WHERE stul_id = s.id)::int AS scen,
          (SELECT count(*) FROM mapy WHERE stul_id = s.id)::int AS map,
          (SELECT count(*) FROM ucastnici WHERE stul_id = s.id)::int AS hracu,
          (SELECT count(*) FROM zalohy WHERE stul_id = s.id)::int AS zaloh,
          (SELECT max(vytvoreno) FROM zalohy WHERE stul_id = s.id) AS "posledniZaloha"
        FROM stoly s LEFT JOIN kampane k ON k.id = s.kampan_id
        WHERE s.vlastnik = ${id} ORDER BY s.upraveno DESC NULLS LAST`;
      return json((rows as { bajtu: number }[]).map((r) => ({ ...r, bajtu: Number(r.bajtu) })));
    }
    if (akce === 'spravaZpetnaVazba') {
      const jenNevyrizene = parametr(req, 'nevyrizene') === '1';
      const rows = await db`
        SELECT z.id, z.typ, z.text, z.kontext, z.kontakt, z.vytvoreno, z.vyrizeno, z.ucet_id AS "ucetId", u.email AS "ucetEmail", u.jmeno AS "ucetJmeno"
        FROM zpetna_vazba z LEFT JOIN ucty u ON u.id = z.ucet_id
        WHERE (${jenNevyrizene} = false OR NOT z.vyrizeno)
        ORDER BY z.vyrizeno, z.vytvoreno DESC LIMIT 300`;
      return json((rows as { id: number }[]).map((r) => ({ ...r, id: Number(r.id) })));
    }
  }
  return chyba('Neznámá akce');
}

/* ---------------------------------------------------------------- POST */

export async function POST(req: Request) {
  const puvod = overitPuvod(req);
  if (puvod) return puvod;
  const akce = parametr(req, 'akce');
  const telo = await nacistTelo(req);
  if (telo instanceof Response) return telo;
  const db = sql();
  const ip = ipAdresa(req);

  if (akce === 'registrace') {
    const email = normEmail(telo.email);
    const jmeno = String(telo.jmeno ?? '').trim().slice(0, 80);
    const heslo = String(telo.heslo ?? '');
    if (!email) return chyba('Zadejte platný e-mail');
    if (!jmeno) return chyba('Zadejte své jméno nebo přezdívku');
    if (heslo.length < MIN_HESLO) return chyba(`Heslo musí mít aspoň ${MIN_HESLO} znaků`);
    if (heslo.length > 200) return chyba('Heslo je moc dlouhé');
    if (await prekrocenLimit(`registrace:${ip}`, 5, HODINA)) return chyba('Příliš mnoho registrací z této sítě. Zkuste to za hodinu.', 429);
    const uz = (await db`SELECT 1 FROM ucty WHERE email = ${email}`) as unknown[];
    if (uz.length) return chyba('Účet s tímto e-mailem už existuje. Přihlaste se, nebo si nechte poslat nové heslo.', 409);
    // host (zkouší bez registrace) → účet se převede na místě, dobrodružství zůstanou
    const hostRelace = await ucetZPozadavku(req);
    if (hostRelace) {
      const h = (await db`SELECT host FROM ucty WHERE id = ${hostRelace.id}`) as { host: boolean }[];
      if (h[0]?.host) {
        const hashH = await hashHesla(heslo);
        const up = (await db`UPDATE ucty SET email = ${email}, jmeno = ${jmeno}, heslo_hash = ${hashH}, host = false, limit_bajtu = DEFAULT
          WHERE id = ${hostRelace.id} AND host RETURNING id`) as { id: string }[];
        if (up.length) {
          let odeslano = false;
          if (postaNastavena() && !(await prekrocenLimit(`posta:${email}`, 5, HODINA))) odeslano = (await poslatOvereni(req, hostRelace.id, email, jmeno)).ok;
          return json({ ok: true, overeniOdeslano: odeslano, prevedenoZHosta: true });
        }
      }
    }
    const id = nahodneId(12);
    const hash = await hashHesla(heslo);
    const r = (await db`INSERT INTO ucty (id, email, jmeno, heslo_hash) VALUES (${id}, ${email}, ${jmeno}, ${hash}) ON CONFLICT (email) DO NOTHING RETURNING id`) as { id: string }[];
    if (!r.length) return chyba('Účet s tímto e-mailem už existuje.', 409);
    let overeniOdeslano = false;
    if (postaNastavena() && !(await prekrocenLimit(`posta:${email}`, 5, HODINA))) overeniOdeslano = (await poslatOvereni(req, id, email, jmeno)).ok;
    return prihlasit(req, id, { overeniOdeslano });
  }

  if (akce === 'prihlaseni') {
    const email = normEmail(telo.email);
    const heslo = String(telo.heslo ?? '').slice(0, 200);
    if (!email || !heslo) return chyba('Zadejte e-mail a heslo');
    if (await prekrocenLimit(`prihlaseni:${email}:${ip}`, 10, PATNACT_MINUT)) return chyba('Příliš mnoho pokusů o přihlášení. Zkuste to znovu za 15 minut.', 429);
    const r = (await db`SELECT id, heslo_hash AS hash FROM ucty WHERE email = ${email}`) as { id: string; hash: string | null }[];
    const ok = await overitHeslo(heslo, r[0]?.hash ?? null);
    if (!r.length || !ok) return chyba('Nesprávný e-mail nebo heslo', 401);
    return prihlasit(req, r[0].id);
  }

  if (akce === 'odkaz' || akce === 'zapomenute') {
    if (!postaNastavena()) {
      return chyba(akce === 'odkaz'
        ? 'Přihlášení e-mailem zatím není k dispozici (provozovatel nenastavil odesílání e-mailů). Přihlaste se heslem.'
        : 'Obnovu hesla e-mailem zatím nejde použít (provozovatel nenastavil odesílání e-mailů). Napište provozovateli webu.', 503);
    }
    const email = normEmail(telo.email);
    if (!email) return chyba('Zadejte platný e-mail');
    if ((await prekrocenLimit(`posta:${email}`, 5, HODINA)) || (await prekrocenLimit(`posta-ip:${ip}`, 20, HODINA))) {
      return chyba('Příliš mnoho e-mailů za poslední hodinu. Zkuste to později.', 429);
    }
    const r = (await db`SELECT id, jmeno FROM ucty WHERE email = ${email}`) as { id: string; jmeno: string }[];
    if (r.length) {
      const zaklad = zakladUrl(req);
      if (akce === 'odkaz') {
        const { token, kod } = await novyKod('prihlaseni', r[0].id, email, PATNACT_MINUT);
        const url = `${zaklad}/ucet?overit=${token}`;
        await poslatEmail({
          komu: email,
          predmet: `Přihlášení do DnD scény (kód ${kod})`,
          html: emailHtml({
            nadtitul: 'Přihlášení',
            titul: 'Váš přihlašovací odkaz',
            odstavce: ['Klepněte na tlačítko, nebo opište kód do přihlašovacího formuláře. Platí 15 minut a jen jednou.'],
            kod,
            tlacitko: { text: 'Přihlásit se', url },
            pata: 'Pokud jste o přihlášení nežádali, zprávu smažte – bez kódu se k účtu nikdo nedostane.',
          }),
          text: `Přihlašovací kód: ${kod}\n\nNebo otevřete odkaz (platí 15 minut, jen jednou):\n${url}\n\nPokud jste o přihlášení nežádali, zprávu smažte.`,
        });
      } else {
        const { token } = await novyKod('heslo', r[0].id, email, HODINA);
        const url = `${zaklad}/ucet?heslo=${token}`;
        await poslatEmail({
          komu: email,
          predmet: 'Nové heslo · DnD scéna',
          html: emailHtml({
            nadtitul: 'Zapomenuté heslo',
            titul: 'Nastavte si nové heslo',
            odstavce: ['Někdo (snad vy) požádal o nové heslo k účtu v DnD scéně. Odkaz platí hodinu a jen jednou.'],
            tlacitko: { text: 'Nastavit nové heslo', url },
            pata: 'Pokud jste o nové heslo nežádali, zprávu smažte – vaše heslo zůstává beze změny.',
          }),
          text: `Nové heslo pro DnD scénu nastavíte zde (platí hodinu, jen jednou):\n${url}\n\nPokud jste o nové heslo nežádali, zprávu smažte.`,
        });
      }
    }
    return json({ ok: true, zprava: OBECNE_ODESLANO });
  }

  if (akce === 'overit') {
    // { token } z odkazu, nebo { email, kod } opsaný z e-mailu
    let hash: string;
    if (telo.token) {
      const token = String(telo.token);
      if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return chyba('Odkaz je neplatný nebo už vypršel', 400);
      if (await prekrocenLimit(`overit-ip:${ip}`, 30, PATNACT_MINUT)) return chyba('Příliš mnoho pokusů. Zkuste to za 15 minut.', 429);
      hash = sha256(token);
    } else {
      const email = normEmail(telo.email);
      const kod = String(telo.kod ?? '').replace(/\s+/g, '');
      if (!email || !/^\d{6}$/.test(kod)) return chyba('Zadejte e-mail a šestimístný kód');
      if ((await prekrocenLimit(`overit:${email}`, 10, PATNACT_MINUT)) || (await prekrocenLimit(`overit-ip:${ip}`, 30, PATNACT_MINUT))) {
        return chyba('Příliš mnoho pokusů. Zkuste to za 15 minut.', 429);
      }
      hash = sha256(`kod:${email}:${kod}`);
    }
    const r = (await db`UPDATE ucet_kody SET pouzito = now()
      WHERE hash = ${hash} AND pouzito IS NULL AND vyprsi > now() AND ucel IN ('prihlaseni', 'overeni')
      RETURNING ucet_id AS "ucetId", email, ucel`) as { ucetId: string | null; email: string; ucel: string }[];
    if (!r.length || !r[0].ucetId) return chyba('Kód nebo odkaz je neplatný, už byl použitý, nebo vypršel', 400);
    // druhý kód téže zprávy (odkaz ↔ šestimístný kód) už nesmí jít použít
    if (r[0].ucel === 'prihlaseni') await db`UPDATE ucet_kody SET pouzito = now() WHERE email = ${r[0].email} AND ucel = 'prihlaseni' AND pouzito IS NULL`;
    // kdo otevřel odkaz z e-mailu, ten e-mail ovládá
    // první ověření z prohlížeče, který k účtu přihlášený není: heslo i relace mohl založit někdo jiný, proto přestanou platit
    const prihlaseny = await ucetZPozadavku(req);
    if (prihlaseny?.id !== r[0].ucetId) {
      const zruseno = (await db`UPDATE ucty SET heslo_hash = NULL, overen = true WHERE id = ${r[0].ucetId} AND NOT overen RETURNING id`) as { id: string }[];
      if (zruseno.length) await db`DELETE FROM relace WHERE ucet_id = ${r[0].ucetId}`;
    }
    await db`UPDATE ucty SET overen = true WHERE id = ${r[0].ucetId}`;
    return prihlasit(req, r[0].ucetId, { overeno: true });
  }

  if (akce === 'odhlaseni') {
    const ucet = await ucetZPozadavku(req);
    if (ucet) await db`DELETE FROM relace WHERE token_hash = ${ucet.relace}`;
    return sCookie({ ok: true }, cookieRelace(req, null));
  }

  if (akce === 'zmenaHesla' && telo.token) {
    // obnova zapomenutého hesla odkazem z e-mailu
    const token = String(telo.token);
    const nove = String(telo.nove ?? '');
    if (nove.length < MIN_HESLO || nove.length > 200) return chyba(`Heslo musí mít aspoň ${MIN_HESLO} znaků`);
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return chyba('Odkaz je neplatný nebo už vypršel');
    const r = (await db`UPDATE ucet_kody SET pouzito = now() WHERE hash = ${sha256(token)} AND ucel = 'heslo' AND pouzito IS NULL AND vyprsi > now()
      RETURNING ucet_id AS "ucetId"`) as { ucetId: string | null }[];
    if (!r.length || !r[0].ucetId) return chyba('Odkaz je neplatný, už byl použitý, nebo vypršel. Požádejte o nový.');
    await db`UPDATE ucty SET heslo_hash = ${await hashHesla(nove)}, overen = true WHERE id = ${r[0].ucetId}`;
    await db`DELETE FROM relace WHERE ucet_id = ${r[0].ucetId}`;
    return prihlasit(req, r[0].ucetId);
  }

  if (akce === 'zpetnaVazba') {
    // hlášení chyby / nápad / dotaz – i bez přihlášení (hráči)
    const ja = await ucetZPozadavku(req);
    if (String(telo.web ?? '').trim()) return json({ ok: true }); // past na roboty: skryté pole vyplní jen robot
    const typ = String(telo.typ ?? '');
    if (!TYPY_ZV[typ]) return chyba('Vyberte, jestli jde o chybu, nápad, nebo dotaz');
    const text = String(telo.text ?? '').trim();
    if (!text) return chyba('Napište prosím, co se stalo nebo co navrhujete');
    if (text.length > 2000) return chyba('Text je moc dlouhý (nejvýše 2000 znaků)');
    const zadanyKontakt = String(telo.kontakt ?? '').trim();
    // host (vyzkoušení bez registrace) má jen zástupný e-mail @host.invalid – ten se nikdy nepoužije
    const jaEmail = ja && !ja.email.endsWith('@host.invalid') ? ja.email : null;
    const kontakt = jaEmail ?? (normEmail(zadanyKontakt) || null);
    if (kontakt?.endsWith('@host.invalid')) return chyba('Kontaktní e-mail nevypadá platně (nebo ho nechte prázdný)');
    if (!jaEmail && zadanyKontakt && !kontakt) return chyba('Kontaktní e-mail nevypadá platně (nebo ho nechte prázdný)');
    const k = (telo.kontext ?? {}) as Record<string, unknown>;
    const kontext = {
      cesta: bezpecnaCesta(k.cesta),
      prohlizec: String(k.prohlizec ?? req.headers.get('user-agent') ?? '').slice(0, 300),
      sestaveni: String(k.sestaveni ?? '').slice(0, 40),
      obrazovka: String(k.obrazovka ?? '').slice(0, 20),
    };
    if (await prekrocenLimit(`zpetna:${ja ? ja.id : `ip:${ip}`}`, 5, HODINA)) return chyba('Za poslední hodinu jste poslali už pět zpráv. Zkuste to prosím později.', 429);
    const r = (await db`INSERT INTO zpetna_vazba (ucet_id, typ, text, kontext, kontakt)
      VALUES (${ja?.id ?? null}, ${typ}, ${text}, ${JSON.stringify(kontext)}::jsonb, ${kontakt}) RETURNING id`) as { id: number }[];
    let odeslano = false;
    const spravce = (process.env.SPRAVCE_EMAIL || '').trim().toLowerCase();
    if (postaNastavena() && spravce) {
      const od = ja && jaEmail ? `${ja.jmeno} <${ja.email}> (přihlášený Pán jeskyně)` : ja ? `${ja.jmeno || 'host'} (host bez registrace)${kontakt ? `, kontakt ${kontakt}` : ''}` : kontakt ? `${kontakt} (nepřihlášený)` : 'anonym (nepřihlášený, bez kontaktu)';
      const radky: [string, string][] = [
        ['Typ', TYPY_ZV[typ]],
        ['Od', od],
        ['Stránka', kontext.cesta || '–'],
        ['Prohlížeč', kontext.prohlizec || '–'],
        ['Obrazovka', kontext.obrazovka || '–'],
        ['Sestavení', kontext.sestaveni || '–'],
        ['Číslo zprávy', String(r[0].id)],
      ];
      const v = await poslatEmail({
        komu: spravce,
        predmet: `DnD scéna – zpětná vazba: ${TYPY_ZV[typ]}`,
        html: prostyEmailHtml(`${TYPY_ZV[typ]} od uživatele DnD scény`, radky, text),
        text: `${text}\n\n${radky.map(([a, b]) => `${a}: ${b}`).join('\n')}\n\nVšechny zprávy: ${zakladUrl(req)}/sprava`,
        odpovedet: kontakt ?? undefined,
      });
      odeslano = v.ok;
    }
    return json({ ok: true, odeslano });
  }

  /* ---------- dál jen přihlášený účet ---------- */
  const ucet = await ucetZPozadavku(req);
  if (!ucet) return json({ chyba: 'Nejste přihlášeni', prihlaseni: true }, 401);

  if (akce === 'zmenaHesla') {
    const nove = String(telo.nove ?? '');
    if (nove.length < MIN_HESLO || nove.length > 200) return chyba(`Nové heslo musí mít aspoň ${MIN_HESLO} znaků`);
    if (await prekrocenLimit(`heslo:${ucet.id}`, 10, PATNACT_MINUT)) return chyba('Příliš mnoho pokusů. Zkuste to za 15 minut.', 429);
    const r = (await db`SELECT heslo_hash AS hash FROM ucty WHERE id = ${ucet.id}`) as { hash: string | null }[];
    if (r[0]?.hash && !(await overitHeslo(String(telo.stare ?? ''), r[0].hash))) return chyba('Současné heslo nesedí', 403);
    await db`UPDATE ucty SET heslo_hash = ${await hashHesla(nove)} WHERE id = ${ucet.id}`;
    // ostatní zařízení se musí přihlásit znovu
    await db`DELETE FROM relace WHERE ucet_id = ${ucet.id} AND token_hash <> ${ucet.relace}`;
    return json({ ok: true });
  }

  if (akce === 'profil') {
    const jmeno = String(telo.jmeno ?? '').trim().slice(0, 80);
    if (!jmeno) return chyba('Jméno nesmí být prázdné');
    await db`UPDATE ucty SET jmeno = ${jmeno} WHERE id = ${ucet.id}`;
    return json({ ok: true });
  }

  if (akce === 'overeniZnovu') {
    if (ucet.overen) return json({ ok: true, zprava: 'E-mail už je ověřený.' });
    if (!postaNastavena()) return chyba('Odesílání e-mailů zatím není nastavené', 503);
    if (await prekrocenLimit(`posta:${ucet.email}`, 5, HODINA)) return chyba('Příliš mnoho e-mailů za poslední hodinu. Zkuste to později.', 429);
    const r = await poslatOvereni(req, ucet.id, ucet.email, ucet.jmeno);
    return r.ok ? json({ ok: true, zprava: 'Ověřovací e-mail je na cestě.' }) : chyba('E-mail se nepodařilo odeslat', 502);
  }

  if (akce === 'odhlasitVsude') {
    await db`DELETE FROM relace WHERE ucet_id = ${ucet.id} AND token_hash <> ${ucet.relace}`;
    return json({ ok: true });
  }

  if (akce === 'odhlasitRelaci') {
    const id = String(telo.id ?? '');
    if (!/^[0-9a-f]{12}$/.test(id)) return chyba('Neplatné zařízení');
    await db`DELETE FROM relace WHERE ucet_id = ${ucet.id} AND left(token_hash, 12) = ${id}`;
    return json({ ok: true });
  }

  if (akce === 'prepocitat') {
    await prepocitatVyuziti(ucet.id);
    const r = (await db`SELECT ulozeno_bajtu AS u FROM ucty WHERE id = ${ucet.id}`) as { u: number }[];
    return json({ ulozenoBajtu: Number(r[0]?.u ?? 0) });
  }

  if (akce === 'smazat') {
    // potvrzení opsáním e-mailu (host bez e-mailu: slovem SMAZAT); smaže i všechna vlastní dobrodružství (a soubory) a vlastní kampaně
    const hostRadek = (await db`SELECT host FROM ucty WHERE id = ${ucet.id}`) as { host: boolean }[];
    if (hostRadek[0]?.host) {
      if (String(telo.potvrzeni ?? '').trim().toUpperCase() !== 'SMAZAT') return chyba('Pro potvrzení napište SMAZAT');
    } else if (normEmail(telo.email) !== ucet.email) return chyba('Pro potvrzení opište přesně e-mail svého účtu');
    const pocet = await smazatUcetUplne(ucet.id);
    return sCookie({ ok: true, smazanoDobrodruzstvi: pocet }, cookieRelace(req, null));
  }

  /* ---------- správa aplikace (jen správce) ---------- */
  if (akce?.startsWith('sprava')) {
    if (!jeSpravce(ucet)) return chyba('Tohle smí jen správce aplikace', 403);
    if (akce === 'spravaUcet') {
      const cil = (await db`SELECT id, email, jmeno, overen FROM ucty WHERE id = ${String(telo.ucet ?? '')}`) as { id: string; email: string; jmeno: string; overen: boolean }[];
      if (!cil.length) return chyba('Účet neexistuje', 404);
      const u = cil[0];
      if (telo.limitBajtu !== undefined) {
        const limit = Math.round(Number(telo.limitBajtu));
        if (!Number.isFinite(limit) || limit < 0 || limit > 1024 ** 4) return chyba('Neplatný limit');
        await db`UPDATE ucty SET limit_bajtu = ${limit} WHERE id = ${u.id}`;
      }
      if (telo.blokovan !== undefined) {
        const blok = Boolean(telo.blokovan);
        if (blok && u.id === ucet.id) return chyba('Sami sebe zablokovat nemůžete');
        await db`UPDATE ucty SET blokovan = ${blok} WHERE id = ${u.id}`;
        if (blok) await db`DELETE FROM relace WHERE ucet_id = ${u.id}`;
      }
      if (telo.overeniZnovu) {
        if (u.overen) return json({ ok: true, zprava: 'E-mail už je ověřený.' });
        if (u.email.endsWith('@host.invalid')) return chyba('Host (vyzkoušení bez registrace) nemá skutečný e-mail');
        if (!postaNastavena()) return chyba('Odesílání e-mailů není nastavené', 503);
        if (await prekrocenLimit(`posta:${u.email}`, 5, HODINA)) return chyba('Na tuto adresu odešlo za hodinu už pět e-mailů. Zkuste to později.', 429);
        const r = await poslatOvereni(req, u.id, u.email, u.jmeno);
        if (!r.ok) return chyba('E-mail se nepodařilo odeslat', 502);
        return json({ ok: true, zprava: `Ověřovací e-mail odešel na ${u.email}.` });
      }
      if (telo.smazat) {
        if (u.id === ucet.id) return chyba('Vlastní účet smažte na stránce Účet');
        if (normEmail(telo.potvrzeni) !== u.email) return chyba('Pro potvrzení opište přesně e-mail mazaného účtu');
        const pocet = await smazatUcetUplne(u.id);
        return json({ ok: true, smazanoDobrodruzstvi: pocet });
      }
      return json({ ok: true });
    }
    if (akce === 'spravaPrepocitat') {
      const ucty = (await db`SELECT id FROM ucty`) as { id: string }[];
      for (const u of ucty) await prepocitatVyuziti(u.id);
      return json({ ok: true, uctu: ucty.length });
    }
    if (akce === 'spravaZpetnaVazba') {
      const id = String(telo.id ?? '');
      if (!/^\d{1,18}$/.test(id)) return chyba('Neplatná zpráva');
      if (telo.smazat) await db`DELETE FROM zpetna_vazba WHERE id = ${id}`;
      else await db`UPDATE zpetna_vazba SET vyrizeno = ${Boolean(telo.vyrizeno)} WHERE id = ${id}`;
      return json({ ok: true });
    }
    return chyba('Neznámá akce');
  }

  if (akce === 'prevzit') {
    // správce si vezme původní dobrodružství nebo kampaň bez vlastníka (nikdy nic automaticky)
    if (!(ucet.spravce || maBytSpravce(ucet))) return chyba('Tohle smí jen správce aplikace', 403);
    if (telo.kampan) {
      const k = (await db`UPDATE kampane SET vlastnik = ${ucet.id} WHERE id = ${String(telo.kampan)} AND vlastnik IS NULL RETURNING id`) as unknown[];
      if (!k.length) return chyba('Kampaň neexistuje, nebo už má vlastníka', 404);
      // dobrodružství kampaně bez vlastníka patří k ní
      await db`UPDATE stoly SET vlastnik = ${ucet.id} WHERE kampan_id = ${String(telo.kampan)} AND vlastnik IS NULL`;
    } else {
      const s = (await db`UPDATE stoly SET vlastnik = ${ucet.id} WHERE id = ${String(telo.stul ?? '')} AND vlastnik IS NULL RETURNING id`) as unknown[];
      if (!s.length) return chyba('Dobrodružství neexistuje, nebo už má vlastníka', 404);
    }
    await prepocitatVyuziti(ucet.id);
    return json({ ok: true });
  }

  return chyba('Neznámá akce');
}
