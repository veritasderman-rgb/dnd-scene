import { chyba, json, nahodneId, overitPristup, parametr, prekrocenLimit, sql, zapsatDenik, zvysitVerzi } from './_lib.js';
import type { Ucastnik } from '../src/types.js';

function odkaz(req: Request, stul: string, klic: string) {
  const zaklad = (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
  return `${zaklad}/hrac/${stul}?k=${klic}`;
}

function radek(req: Request, r: Ucastnik & { klic: string }, stul: string): Ucastnik {
  return { ...r, id: Number(r.id), odkaz: odkaz(req, stul, r.klic) };
}

/**
 * GET /api/hraci?stul=STUL — hráči dobrodružství s osobními odkazy (PIN).
 * GET /api/hraci?k=KLIC — hráč se podle svého tajného klíče z odkazu dozví, kdo je (bez PINu).
 *   Vrací i aktuální `stulId` – člen družiny kampaně se s ní přesouvá mezi dobrodružstvími a klient podle toho přesměruje.
 * Všechny akce hráče s klíčem se ověřují proti hráčovu AKTUÁLNÍMU stul_id z databáze, nikdy proti id z URL.
 */
export async function GET(req: Request) {
  const db = sql();
  const k = parametr(req, 'k');
  /** ?k=…&zapisky | ?k=…&zpravy — zápisník družiny a moje zprávy od PJ */
  if (k && (parametr(req, 'zapisky') !== null || parametr(req, 'zpravy') !== null)) {
    const h = (await db`SELECT id, stul_id AS "stulId", kampan_id AS "kampanId" FROM ucastnici WHERE klic = ${k}`) as { id: number; stulId: string; kampanId: string | null }[];
    if (!h.length) return chyba('Neplatný odkaz hráče', 404);
    if (parametr(req, 'zapisky') !== null) {
      // člen družiny kampaně vidí zápisník ze všech dobrodružství kampaně (družina si ho nese s sebou)
      const rows = h[0].kampanId
        ? await db`SELECT z.id, z.autor, z.ucastnik_id AS "ucastnikId", z.text, z.vytvoreno, z.stul_id AS "stulId", s.nazev AS "stulNazev" FROM zapisky z JOIN stoly s ON s.id = z.stul_id
            WHERE z.stul_id = ${h[0].stulId} OR z.stul_id IN (SELECT s.id FROM stoly s WHERE s.kampan_id = ${h[0].kampanId})
            ORDER BY z.vytvoreno DESC LIMIT 300`
        : await db`SELECT id, autor, ucastnik_id AS "ucastnikId", text, vytvoreno FROM zapisky WHERE stul_id = ${h[0].stulId} ORDER BY vytvoreno DESC LIMIT 300`;
      // (zprávy níže se berou vždy podle hráče, tedy ze všech dobrodružství)
      return json((rows as { id: number }[]).map((r) => ({ ...r, id: Number(r.id), ucastnikId: (r as { ucastnikId?: unknown }).ucastnikId == null ? null : Number((r as { ucastnikId?: unknown }).ucastnikId) })));
    }
    const rows = await db`SELECT id, ucastnik_id AS "ucastnikId", text, precteno, vytvoreno FROM zpravy WHERE ucastnik_id = ${h[0].id} ORDER BY vytvoreno DESC LIMIT 100`;
    return json((rows as { id: number; ucastnikId: number }[]).map((r) => ({ ...r, id: Number(r.id), ucastnikId: Number(r.ucastnikId) })));
  }
  if (k) {
    const rows = (await db`SELECT id, stul_id AS "stulId", jmeno, postava, barva, portret, zeton, citat, popis, bonusy, kouzla FROM ucastnici WHERE klic = ${k}`) as {
      id: number; stulId: string; jmeno: string; postava: string; barva: string;
    }[];
    if (!rows.length) return chyba('Neplatný odkaz hráče', 404);
    return json({ ...rows[0], id: Number(rows[0].id) });
  }
  const stul = parametr(req, 'stul');
  const zamitnuto = await overitPristup(req, stul);
  if (zamitnuto) return zamitnuto;
  if (!stul) return chyba('Chybí stul');
  const rows = (await db`SELECT id, jmeno, postava, email, klic, barva, pozvano, portret, zeton, citat, popis, bonusy, kouzla FROM ucastnici WHERE stul_id = ${stul} ORDER BY id`) as (Ucastnik & { klic: string })[];
  return json(rows.map((r) => radek(req, r, stul)));
}

/**
 * POST /api/hraci?stul=STUL  { id?, jmeno, postava, email, barva } — přidá / upraví hráče.
 * POST /api/hraci?stul=STUL&akce=pozvat  { ids?: number[] } — rozešle e-mailem osobní odkazy (všem s e-mailem, nebo vybraným).
 * POST /api/hraci?stul=STUL&akce=novyKlic  { id } — zneplatní starý odkaz a vytvoří nový.
 */
export async function POST(req: Request) {
  /* ---------- akce hráče s klíčem z odkazu (bez PINu) ---------- */
  const k = parametr(req, 'k');
  if (k) {
    const db = sql();
    const akceHrace = parametr(req, 'akce');
    const telo = (await req.json().catch(() => /* prázdné nebo neplatné tělo = bez parametrů */ ({}))) as Record<string, unknown>;
    const h = (await db`SELECT id, stul_id AS "stulId", jmeno, postava FROM ucastnici WHERE klic = ${k}`) as { id: number; stulId: string; jmeno: string; postava: string }[];
    if (!h.length) return chyba('Neplatný odkaz hráče', 404);
    const ja = h[0];
    const jmenoPostavy = ja.postava || ja.jmeno;

    if (akceHrace === 'zapisek') {
      const text = String(telo.text || '').trim().slice(0, 4000);
      if (!text) return chyba('Prázdný zápisek');
      const rows = (await db`INSERT INTO zapisky (stul_id, autor, ucastnik_id, text) VALUES (${ja.stulId}, ${jmenoPostavy}, ${ja.id}, ${text}) RETURNING id`) as { id: number }[];
      return json({ id: Number(rows[0].id) });
    }
    if (akceHrace === 'precteno') {
      await db`UPDATE zpravy SET precteno = now() WHERE ucastnik_id = ${ja.id} AND precteno IS NULL`;
      return json({ ok: true });
    }
    if (akceHrace === 'profil') {
      // hráč si upraví vizitku a seznam kouzel
      const portret = telo.portret === undefined ? undefined : telo.portret ? String(telo.portret) : null;
      const citat = telo.citat === undefined ? undefined : String(telo.citat).slice(0, 300);
      const popis = telo.popis === undefined ? undefined : String(telo.popis).slice(0, 1000);
      const kouzla = Array.isArray(telo.kouzla) ? JSON.stringify((telo.kouzla as unknown[]).map(String).slice(0, 120)) : undefined;
      // rychlost chůze ve stopách (násobek 5, 5–120); null = smazat vlastní rychlost (platí 30 ft = 9 m)
      let rychlost: number | null | undefined;
      if (telo.rychlost === null) rychlost = null;
      else if (telo.rychlost !== undefined) {
        const r = Math.round(Number(telo.rychlost) / 5) * 5;
        if (!Number.isFinite(r) || r < 5 || r > 120) return chyba('Neplatná rychlost');
        rychlost = r;
      }
      await db`UPDATE ucastnici SET
        portret = CASE WHEN ${portret !== undefined} THEN ${portret ?? null} ELSE portret END,
        citat = coalesce(${citat ?? null}, citat),
        popis = coalesce(${popis ?? null}, popis),
        kouzla = coalesce(${kouzla ?? null}::jsonb, kouzla),
        bonusy = CASE
          WHEN ${rychlost === undefined} THEN bonusy
          WHEN ${rychlost === null} THEN coalesce(bonusy, '{}'::jsonb) - 'rychlost'
          ELSE coalesce(bonusy, '{}'::jsonb) || jsonb_build_object('rychlost', ${rychlost ?? 0}::int) END
        WHERE id = ${ja.id}`;
      await zvysitVerzi(ja.stulId);
      return json({ ok: true });
    }
    if (akceHrace === 'iniciativa') {
      // hráč zadá iniciativu (z aplikace nebo z fyzického hodu) → zapíše se rovnou do pořadí u jeho žetonu / jména
      const hodnota = Math.round(Number(telo.hodnota));
      if (!Number.isFinite(hodnota) || hodnota < -10 || hodnota > 60) return chyba('Neplatná hodnota');
      const st = (await db`SELECT stav FROM stoly WHERE id = ${ja.stulId}`) as { stav: { iniciativa?: { polozky?: { id: string; tokenId: string | null; nazev: string; hrac: boolean; hodnota: number }[] }; mapa?: number; rezim?: string } }[];
      const stav = st[0]?.stav ?? {};
      const ini = { zapnuta: false, kolo: 1, naTahu: 0, ukazatNaTv: true, polozky: [], ...(stav.iniciativa ?? {}) } as { polozky: { id: string; tokenId: string | null; nazev: string; hrac: boolean; hodnota: number; nepritelId?: number | null; skryta?: boolean }[] };
      let tokenId: string | null = null;
      if (stav.rezim === 'mapa' && stav.mapa) {
        const m = (await db`SELECT tokeny FROM mapy WHERE id = ${stav.mapa}`) as { tokeny: { id: string; hrac?: string | null }[] }[];
        tokenId = m[0]?.tokeny.find((t) => String(t.hrac ?? '') === String(ja.id))?.id ?? null;
      }
      const existujici = ini.polozky.find((p) => (tokenId && p.tokenId === tokenId) || (p.hrac && p.nazev === jmenoPostavy));
      if (existujici) existujici.hodnota = hodnota;
      else ini.polozky.push({ id: crypto.randomUUID(), nazev: jmenoPostavy, hodnota, tokenId, nepritelId: null, hrac: true, skryta: false });
      await db`UPDATE stoly SET stav = stav || ${JSON.stringify({ iniciativa: ini })}::jsonb, verze = verze + 1, upraveno = now() WHERE id = ${ja.stulId}`;
      await zapsatDenik(ja.stulId, 'iniciativa', `${jmenoPostavy}: iniciativa ${hodnota}`);
      return json({ ok: true });
    }
    if (akceHrace === 'kouzlo') {
      // hráč sešle kouzlo → TV ukáže kartu
      const klic = String(telo.klic || '');
      const kz = (await db`SELECT nazev, nazev_cz FROM kouzla WHERE klic = ${klic}`) as { nazev: string; nazev_cz: string | null }[];
      if (!kz.length) return chyba('Kouzlo neexistuje', 404);
      await db`INSERT INTO udalosti (stul_id, typ, data) VALUES (${ja.stulId}, 'kouzloKarta', ${JSON.stringify({ klic, kdo: jmenoPostavy })}::jsonb)`;
      await zapsatDenik(ja.stulId, 'kouzlo', `${jmenoPostavy} sesílá ${kz[0].nazev_cz || kz[0].nazev}`);
      return json({ ok: true });
    }
    return chyba('Neznámá akce');
  }

  const stul = parametr(req, 'stul');
  const zamitnuto = await overitPristup(req, stul);
  if (zamitnuto) return zamitnuto;
  if (!stul) return chyba('Chybí stul');
  const akce = parametr(req, 'akce');
  const telo = (await req.json().catch(() => /* prázdné nebo neplatné tělo = bez parametrů */ ({}))) as Record<string, unknown>;
  const db = sql();

  if (akce === 'pozvat') {
    // účet hosta (zkoušení bez registrace) nesmí rozesílat e-maily
    const vl = (await db`SELECT u.host, s.vlastnik FROM stoly s JOIN ucty u ON u.id = s.vlastnik WHERE s.id = ${stul}`) as { host: boolean; vlastnik: string }[];
    if (vl[0]?.host) return chyba('Pozvánky e-mailem jsou dostupné po registraci. Odkaz hráči můžeš zkopírovat nebo ukázat jako QR kód.', 403);
    const klicApi = process.env.RESEND_API_KEY;
    if (!klicApi) return chyba('Odesílání e-mailů není nastavené (chybí RESEND_API_KEY ve Vercelu)', 503);
    const ids = Array.isArray(telo.ids) ? (telo.ids as unknown[]).map(Number) : null;
    const st = (await db`SELECT nazev FROM stoly WHERE id = ${stul}`) as { nazev: string }[];
    if (!st.length) return chyba('Dobrodružství neexistuje', 404);
    const hraci = (await db`SELECT id, jmeno, postava, email, klic FROM ucastnici WHERE stul_id = ${stul} AND email <> '' ORDER BY id`) as (Ucastnik & { klic: string })[];
    const vyber = hraci.filter((h) => !ids || ids.includes(Number(h.id)));
    const vysledky: { id: number; ok: boolean; chyba?: string }[] = [];
    for (const h of vyber) {
      if ((await prekrocenLimit(`pozvanka-na:${h.email.toLowerCase()}`, 5, 3600)) || (await prekrocenLimit(`pozvanky:${vl[0]?.vlastnik ?? stul}`, 60, 3600))) {
        vysledky.push({ id: Number(h.id), ok: false, chyba: 'Příliš mnoho e-mailů za poslední hodinu. Zkuste to později.' });
        continue;
      }
      const url = odkaz(req, stul, h.klic);
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${klicApi}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: process.env.MAIL_FROM || 'DnD scéna <dnd@josefpavlovic.cz>',
          to: [h.email],
          subject: `Pozvánka do dobrodružství: ${st[0].nazev}`,
          html: emailHtml(st[0].nazev, h.jmeno, h.postava, url),
          text: emailText(st[0].nazev, h.jmeno, h.postava, url),
        }),
      });
      if (res.ok) {
        await db`UPDATE ucastnici SET pozvano = now() WHERE id = ${h.id}`;
        vysledky.push({ id: Number(h.id), ok: true });
      } else {
        vysledky.push({ id: Number(h.id), ok: false, chyba: (await res.text()).slice(0, 200) });
      }
    }
    const odeslano = vysledky.filter((v) => v.ok).length;
    if (odeslano) await zapsatDenik(stul, 'hraci', `Pozvánky rozeslány (${odeslano})`);
    return json({ odeslano, vysledky });
  }

  if (akce === 'novyKlic') {
    const klic = nahodneId(24);
    await db`UPDATE ucastnici SET klic = ${klic}, pozvano = NULL WHERE id = ${Number(telo.id)} AND stul_id = ${stul}`;
    return json({ ok: true });
  }

  const jmeno = String(telo.jmeno || '').trim().slice(0, 80);
  if (!jmeno) return chyba('Chybí jméno hráče');
  const postava = String(telo.postava || '').trim().slice(0, 80);
  const email = String(telo.email || '').trim().slice(0, 200);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return chyba('Neplatný e-mail');
  const barva = /^#[0-9a-f]{6}$/i.test(String(telo.barva)) ? String(telo.barva) : '#3b82f6';
  const id = Number(telo.id) || 0;
  const bonusy = telo.bonusy && typeof telo.bonusy === 'object' ? JSON.stringify(telo.bonusy) : null;
  const portret = telo.portret === undefined ? undefined : telo.portret ? String(telo.portret) : null;
  const zeton = telo.zeton === undefined ? undefined : telo.zeton ? String(telo.zeton) : null;
  if (id && (bonusy || portret !== undefined || zeton !== undefined || telo.citat !== undefined || telo.popis !== undefined)) {
    await db`UPDATE ucastnici SET bonusy = coalesce(${bonusy}::jsonb, bonusy),
      portret = CASE WHEN ${portret !== undefined} THEN ${portret ?? null} ELSE portret END,
      zeton = CASE WHEN ${zeton !== undefined} THEN ${zeton ?? null} ELSE zeton END,
      citat = coalesce(${telo.citat === undefined ? null : String(telo.citat).slice(0, 300)}, citat),
      popis = coalesce(${telo.popis === undefined ? null : String(telo.popis).slice(0, 1000)}, popis)
      WHERE id = ${id} AND stul_id = ${stul}`;
  }
  const rows = (id
    ? await db`UPDATE ucastnici SET jmeno = ${jmeno}, postava = ${postava}, email = ${email}, barva = ${barva} WHERE id = ${id} AND stul_id = ${stul} RETURNING id`
    : // nový hráč v dobrodružství, kde je právě družina kampaně, se k družině rovnou přidá
      await db`INSERT INTO ucastnici (stul_id, jmeno, postava, email, klic, barva, portret, zeton, kampan_id)
        VALUES (${stul}, ${jmeno}, ${postava}, ${email}, ${nahodneId(24)}, ${barva}, ${portret ?? null}, ${zeton ?? null},
          (SELECT k.id FROM kampane k WHERE k.aktivni_stul = ${stul} LIMIT 1)) RETURNING id`) as { id: number }[];
  if (!rows.length) return chyba('Hráč neexistuje', 404);
  await zvysitVerzi(stul);
  return json({ id: Number(rows[0].id) });
}

/** DELETE /api/hraci?stul=STUL&ucastnik=ID */
export async function DELETE(req: Request) {
  const stul = parametr(req, 'stul');
  const zamitnuto = await overitPristup(req, stul);
  if (zamitnuto) return zamitnuto;
  const id = Number(parametr(req, 'ucastnik'));
  if (!stul || !id) return chyba('Chybí parametry');
  await sql()`DELETE FROM ucastnici WHERE id = ${id} AND stul_id = ${stul}`;
  await zvysitVerzi(stul);
  return json({ ok: true });
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

function emailText(dobrodruzstvi: string, jmeno: string, postava: string, url: string) {
  return `Ahoj ${jmeno},

zveme tě do dobrodružství „${dobrodruzstvi}“${postava ? ` za postavu ${postava}` : ''}.

Tvůj osobní odkaz pro hru (mapa, handouty, kostky a pohyb tvé postavy):
${url}

Odkaz nikomu nepřeposílej – patří jen tobě. Při hře ho otevři v telefonu; nic se neinstaluje.

Ať ti padají dvacítky!
Pán jeskyně`;
}

function emailHtml(dobrodruzstvi: string, jmeno: string, postava: string, url: string) {
  return `<!doctype html><html lang="cs"><body style="margin:0;background:#0d0b09;font-family:Georgia,serif;color:#efe4cc">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0d0b09;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#17130f;border:1px solid #3a2f24;border-radius:14px;padding:32px">
<tr><td style="text-align:center">
<div style="font-size:12px;letter-spacing:4px;color:#a8987c;text-transform:uppercase">Pozvánka do dobrodružství</div>
<h1 style="font-family:Georgia,serif;color:#f0cf7e;font-size:28px;margin:12px 0 4px">${esc(dobrodruzstvi)}</h1>
<div style="color:#d4a54a">✦</div>
</td></tr>
<tr><td style="font-size:17px;line-height:1.6;padding-top:16px">
<p>Ahoj ${esc(jmeno)},</p>
<p>zveme tě ke stolu${postava ? ` za postavu <strong style="color:#f0cf7e">${esc(postava)}</strong>` : ''}. Tady je tvůj osobní odkaz – uvidíš v něm mapu, handouty, můžeš házet kostkou a hýbat svou postavou.</p>
</td></tr>
<tr><td align="center" style="padding:20px 0">
<a href="${esc(url)}" style="display:inline-block;background:#d4a54a;color:#1a140c;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:10px;font-family:Arial,sans-serif;font-size:16px">Otevřít moji hru</a>
</td></tr>
<tr><td style="font-size:13px;color:#a8987c;line-height:1.5;font-family:Arial,sans-serif">
Odkaz nikomu nepřeposílej – patří jen tobě. Otevři ho při hře v telefonu, nic se neinstaluje.<br>
Pokud tlačítko nefunguje: <a href="${esc(url)}" style="color:#f0cf7e">${esc(url)}</a>
</td></tr>
</table></td></tr></table></body></html>`;
}
