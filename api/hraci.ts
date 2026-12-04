import { chyba, json, nahodneId, overitPin, parametr, sql, zapsatDenik, zvysitVerzi } from './_lib.js';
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
 */
export async function GET(req: Request) {
  const db = sql();
  const k = parametr(req, 'k');
  if (k) {
    const rows = (await db`SELECT id, stul_id AS "stulId", jmeno, postava, barva FROM ucastnici WHERE klic = ${k}`) as {
      id: number; stulId: string; jmeno: string; postava: string; barva: string;
    }[];
    if (!rows.length) return chyba('Neplatný odkaz hráče', 404);
    return json({ ...rows[0], id: Number(rows[0].id) });
  }
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const stul = parametr(req, 'stul');
  if (!stul) return chyba('Chybí stul');
  const rows = (await db`SELECT id, jmeno, postava, email, klic, barva, pozvano FROM ucastnici WHERE stul_id = ${stul} ORDER BY id`) as (Ucastnik & { klic: string })[];
  return json(rows.map((r) => radek(req, r, stul)));
}

/**
 * POST /api/hraci?stul=STUL  { id?, jmeno, postava, email, barva } — přidá / upraví hráče.
 * POST /api/hraci?stul=STUL&akce=pozvat  { ids?: number[] } — rozešle e-mailem osobní odkazy (všem s e-mailem, nebo vybraným).
 * POST /api/hraci?stul=STUL&akce=novyKlic  { id } — zneplatní starý odkaz a vytvoří nový.
 */
export async function POST(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const stul = parametr(req, 'stul');
  if (!stul) return chyba('Chybí stul');
  const akce = parametr(req, 'akce');
  const telo = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = sql();

  if (akce === 'pozvat') {
    const klicApi = process.env.RESEND_API_KEY;
    if (!klicApi) return chyba('Odesílání e-mailů není nastavené (chybí RESEND_API_KEY ve Vercelu)', 503);
    const ids = Array.isArray(telo.ids) ? (telo.ids as unknown[]).map(Number) : null;
    const st = (await db`SELECT nazev FROM stoly WHERE id = ${stul}`) as { nazev: string }[];
    if (!st.length) return chyba('Dobrodružství neexistuje', 404);
    const hraci = (await db`SELECT id, jmeno, postava, email, klic FROM ucastnici WHERE stul_id = ${stul} AND email <> '' ORDER BY id`) as (Ucastnik & { klic: string })[];
    const vyber = hraci.filter((h) => !ids || ids.includes(Number(h.id)));
    const vysledky: { id: number; ok: boolean; chyba?: string }[] = [];
    for (const h of vyber) {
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
  const rows = (id
    ? await db`UPDATE ucastnici SET jmeno = ${jmeno}, postava = ${postava}, email = ${email}, barva = ${barva} WHERE id = ${id} AND stul_id = ${stul} RETURNING id`
    : await db`INSERT INTO ucastnici (stul_id, jmeno, postava, email, klic, barva) VALUES (${stul}, ${jmeno}, ${postava}, ${email}, ${nahodneId(24)}, ${barva}) RETURNING id`) as { id: number }[];
  if (!rows.length) return chyba('Hráč neexistuje', 404);
  await zvysitVerzi(stul);
  return json({ id: Number(rows[0].id) });
}

/** DELETE /api/hraci?stul=STUL&ucastnik=ID */
export async function DELETE(req: Request) {
  const zamitnuto = overitPin(req);
  if (zamitnuto) return zamitnuto;
  const stul = parametr(req, 'stul');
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
