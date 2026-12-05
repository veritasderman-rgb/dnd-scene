import {
  chyba, json, nahodneId, overitPristupKampan, overitPuvod, parametr, pristupKeStulu, smazatDobrodruzstvi, sql, ucetZPozadavku,
} from './_lib.js';
import { emailHtml, postaNastavena, poslatEmail, zakladUrl } from './_posta.js';
import { vychoziStav } from '../src/types.js';

/**
 * GET /api/stoly — dobrodružství přihlášeného účtu (vlastní + kde je spoluvypravěčem). Bez přihlášení [] a hlavička x-ucet: 0.
 * GET /api/stoly?spoluvypravci=STUL — spoluvypravěči a čekající pozvánky (vlastník i spoluvypravěči).
 */
export async function GET(req: Request) {
  const spol = parametr(req, 'spoluvypravci');
  if (spol) {
    const p = await pristupKeStulu(req, spol);
    if (!p.ok) return p.odpoved;
    const db = sql();
    const [vlastnik, spravci, pozvanky] = await Promise.all([
      db`SELECT u.id, u.jmeno, u.email FROM stoly s JOIN ucty u ON u.id = s.vlastnik WHERE s.id = ${spol}`,
      db`SELECT u.id, u.jmeno, u.email, u.overen, ss.pridano FROM stul_spravci ss JOIN ucty u ON u.id = ss.ucet_id WHERE ss.stul_id = ${spol} ORDER BY ss.pridano`,
      db`SELECT email, vytvoreno FROM stul_pozvanky WHERE stul_id = ${spol} ORDER BY vytvoreno`,
    ]);
    return json({ vlastnik: vlastnik[0] ?? null, spravci, pozvanky, role: p.role, ja: p.ucet?.id ?? null });
  }
  const ucet = await ucetZPozadavku(req);
  if (!ucet) {
    return new Response('[]', { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-ucet': '0' } });
  }
  const rows = await sql()`
    SELECT s.id, s.nazev, s.vytvoreno, s.upraveno, s.kampan_id AS "kampanId",
      CASE WHEN s.vlastnik = ${ucet.id} THEN 'vlastnik' ELSE 'spoluvypravec' END AS role,
      (SELECT count(*)::int FROM sceny c WHERE c.stul_id = s.id) AS "pocetScen",
      (SELECT count(*)::int FROM ucastnici u WHERE u.stul_id = s.id) AS "pocetHracu",
      (SELECT count(*)::int FROM stul_spravci x WHERE x.stul_id = s.id) AS "pocetSpoluvypravecu"
    FROM stoly s
    WHERE s.vlastnik = ${ucet.id} OR s.id IN (SELECT stul_id FROM stul_spravci WHERE ucet_id = ${ucet.id})
    ORDER BY s.upraveno DESC`;
  return new Response(JSON.stringify(rows), { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-ucet': '1' } });
}

/**
 * POST /api/stoly { nazev, kampanId? } — nové dobrodružství přihlášeného účtu (volitelně rovnou v kampani).
 * POST /api/stoly?akce=spoluvypravec { stul, email } — vlastník pozve spoluvypravěče (účet → hned přístup; jinak pozvánka e-mailem).
 */
export async function POST(req: Request) {
  const puvod = overitPuvod(req);
  if (puvod) return puvod;
  const akce = parametr(req, 'akce');
  const telo = (await req.json().catch(() => ({}))) as { nazev?: string; kampanId?: string; stul?: string; email?: string };
  const db = sql();

  if (akce === 'spoluvypravec') {
    const stul = String(telo.stul || '');
    const p = await pristupKeStulu(req, stul, { jenVlastnik: true });
    if (!p.ok) return p.odpoved;
    if (!p.vlastnik) return chyba('Spoluvypravěče jde přidat jen k dobrodružství s vlastníkem. Nejdřív si ho převezměte.', 409);
    const email = String(telo.email || '').trim().toLowerCase().slice(0, 200);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return chyba('Zadejte platný e-mail');
    if (email === p.ucet?.email) return chyba('Vlastníka není potřeba přidávat');
    const ucty = (await db`SELECT id, jmeno, overen FROM ucty WHERE email = ${email}`) as { id: string; jmeno: string; overen: boolean }[];
    const st = (await db`SELECT nazev FROM stoly WHERE id = ${stul}`) as { nazev: string }[];
    const nazev = st[0]?.nazev ?? '';
    const zaklad = zakladUrl(req);
    const kdo = p.ucet?.jmeno || 'Pán jeskyně';
    if (ucty.length) {
      await db`INSERT INTO stul_spravci (stul_id, ucet_id) VALUES (${stul}, ${ucty[0].id}) ON CONFLICT DO NOTHING`;
      if (postaNastavena()) {
        const url = `${zaklad}/`;
        await poslatEmail({
          komu: email,
          predmet: `Jste spoluvypravěč dobrodružství ${nazev}`,
          html: emailHtml({ nadtitul: 'Spoluvypravěč', titul: nazev, odstavce: [`${kdo} vás přidal(a) jako spoluvypravěče. Dobrodružství najdete po přihlášení na úvodní stránce.`], tlacitko: { text: 'Otevřít DnD scénu', url }, pata: 'Pokud nevíte, o co jde, zprávu smažte.' }),
          text: `${kdo} vás přidal(a) jako spoluvypravěče dobrodružství „${nazev}“. Najdete ho po přihlášení: ${url}`,
        });
      }
      return json({ ok: true, stav: 'pridan', jmeno: ucty[0].jmeno, overen: ucty[0].overen });
    }
    await db`INSERT INTO stul_pozvanky (stul_id, email, pozval) VALUES (${stul}, ${email}, ${p.ucet?.id ?? null}) ON CONFLICT DO NOTHING`;
    let odeslano = false;
    if (postaNastavena()) {
      const url = `${zaklad}/ucet?registrace&email=${encodeURIComponent(email)}`;
      odeslano = (await poslatEmail({
        komu: email,
        predmet: `Pozvánka: spoluvypravěč dobrodružství ${nazev}`,
        html: emailHtml({
          nadtitul: 'Pozvánka pro Pána jeskyně',
          titul: nazev,
          odstavce: [`${kdo} vás zve, abyste s ním vedl(a) dobrodružství v aplikaci DnD scéna.`, 'Založte si účet s tímto e-mailem a potvrďte ho odkazem, který vám přijde. Dobrodružství se vám pak samo objeví na úvodní stránce.'],
          tlacitko: { text: 'Vytvořit účet', url },
          pata: 'Pokud pozvánku nečekáte, zprávu smažte.',
        }),
        text: `${kdo} vás zve jako spoluvypravěče dobrodružství „${nazev}“ v DnD scéně.\nZaložte si účet s tímto e-mailem a potvrďte ho: ${url}`,
      })).ok;
    }
    return json({ ok: true, stav: 'pozvan', odeslano });
  }

  const ucet = await ucetZPozadavku(req);
  if (!ucet) return json({ chyba: 'Pro založení dobrodružství se přihlaste', prihlaseni: true }, 401);
  const nazev = (telo.nazev || '').trim().slice(0, 120) || 'Nové dobrodružství';
  const id = nahodneId();
  let kampanId: string | null = null;
  if (telo.kampanId) {
    const z = await overitPristupKampan(req, String(telo.kampanId));
    if (z) return z;
    kampanId = String(telo.kampanId);
  }
  await db`INSERT INTO stoly (id, nazev, stav, kampan_id, vlastnik) VALUES (${id}, ${nazev}, ${JSON.stringify(vychoziStav)}::jsonb, ${kampanId}, ${ucet.id})`;
  if (kampanId) {
    // první dobrodružství kampaně se stane místem, kde je družina
    await db`UPDATE kampane SET aktivni_stul = coalesce(aktivni_stul, ${id}), upraveno = now() WHERE id = ${kampanId}`;
  }
  return json({ id, nazev });
}

/**
 * DELETE /api/stoly?id=STUL — smaže dobrodružství (jen vlastník; původní dobrodružství podle APP_PIN).
 * DELETE /api/stoly?id=STUL&spoluvypravec=UCET — odebere spoluvypravěče (vlastník, nebo spoluvypravěč sám sebe).
 * DELETE /api/stoly?id=STUL&pozvanka=EMAIL — zruší čekající pozvánku (vlastník).
 */
export async function DELETE(req: Request) {
  const id = parametr(req, 'id');
  if (!id) return chyba('Chybí id');
  const spol = parametr(req, 'spoluvypravec');
  const pozvanka = parametr(req, 'pozvanka');
  const db = sql();
  if (spol) {
    const p = await pristupKeStulu(req, id);
    if (!p.ok) return p.odpoved;
    if (p.role !== 'vlastnik' && p.ucet?.id !== spol) return chyba('Odebrat jiné spoluvypravěče smí jen vlastník', 403);
    await db`DELETE FROM stul_spravci WHERE stul_id = ${id} AND ucet_id = ${spol}`;
    return json({ ok: true });
  }
  if (pozvanka) {
    const p = await pristupKeStulu(req, id, { jenVlastnik: true });
    if (!p.ok) return p.odpoved;
    await db`DELETE FROM stul_pozvanky WHERE stul_id = ${id} AND email = ${pozvanka.toLowerCase()}`;
    return json({ ok: true });
  }
  const p = await pristupKeStulu(req, id, { jenVlastnik: true });
  if (!p.ok) return p.odpoved;
  await smazatDobrodruzstvi(id);
  return json({ ok: true });
}
