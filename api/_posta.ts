/** Odesílání e-mailů přes Resend (sdílí vzhled s pozvánkami hráčů v api/hraci.ts). */

export function postaNastavena() {
  return Boolean(process.env.RESEND_API_KEY);
}

export function zakladUrl(req: Request) {
  return (process.env.APP_URL || new URL(req.url).origin).replace(/\/$/, '');
}

/**
 * Adresy na doménách, které poštu nikdy nepřijmou (RFC 2606: .invalid, .test, example.*), se neodesílají –
 * jen se předstírá úspěch. Hodí se pro testy a zbytečně to nezatěžuje Resend.
 */
function falesnaAdresa(email: string) {
  const domena = email.split('@')[1]?.toLowerCase() ?? '';
  return /(^|\.)(invalid|test|example)$/.test(domena) || /^example\.(com|org|net)$/.test(domena);
}

export async function poslatEmail(m: { komu: string; predmet: string; html: string; text: string; odpovedet?: string }): Promise<{ ok: boolean; chyba?: string }> {
  const klic = process.env.RESEND_API_KEY;
  if (!klic) return { ok: false, chyba: 'Odesílání e-mailů není nastavené' };
  if (falesnaAdresa(m.komu)) return { ok: true };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${klic}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || 'DnD scéna <dnd@josefpavlovic.cz>',
        to: [m.komu],
        subject: m.predmet,
        html: m.html,
        text: m.text,
        ...(m.odpovedet ? { reply_to: m.odpovedet } : {}),
      }),
    });
    if (!res.ok) return { ok: false, chyba: `Resend ${res.status}` };
    return { ok: true };
  } catch (err) {
    console.error('Odeslání e-mailu přes Resend selhalo', err);
    return { ok: false, chyba: 'Spojení s Resendem selhalo' };
  }
}

export function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Prosté čitelné HTML zprávy pro správce (zpětná vazba): všechny texty se escapují, odstavce zachovají zalomení. */
export function prostyEmailHtml(titul: string, radky: [string, string][], text: string) {
  const tab = radky.map(([k, v]) => `<tr><td style="padding:3px 12px 3px 0;color:#666;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:3px 0;word-break:break-word">${esc(v)}</td></tr>`).join('');
  return `<!doctype html><html lang="cs"><body style="font-family:Arial,sans-serif;font-size:15px;color:#222;line-height:1.5;max-width:640px;margin:0 auto;padding:16px">
<h2 style="margin:0 0 12px;font-size:18px">${esc(titul)}</h2>
<div style="white-space:pre-wrap;background:#f6f3ec;border:1px solid #e2dccd;border-radius:8px;padding:12px 14px">${esc(text)}</div>
<table style="margin-top:14px;font-size:13px;border-collapse:collapse">${tab}</table>
</body></html>`;
}

/** HTML ve stejném stylu jako pozvánka hráčů (tmavý pergamen, zlaté tlačítko). */
export function emailHtml(o: { nadtitul: string; titul: string; odstavce: string[]; tlacitko?: { text: string; url: string }; kod?: string; pata: string }) {
  return `<!doctype html><html lang="cs"><body style="margin:0;background:#0d0b09;font-family:Georgia,serif;color:#efe4cc">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0d0b09;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#17130f;border:1px solid #3a2f24;border-radius:14px;padding:32px">
<tr><td style="text-align:center">
<div style="font-size:12px;letter-spacing:4px;color:#a8987c;text-transform:uppercase">${esc(o.nadtitul)}</div>
<h1 style="font-family:Georgia,serif;color:#f0cf7e;font-size:26px;margin:12px 0 4px">${esc(o.titul)}</h1>
<div style="color:#d4a54a">✦</div>
</td></tr>
<tr><td style="font-size:17px;line-height:1.6;padding-top:16px">
${o.odstavce.map((p) => `<p>${esc(p)}</p>`).join('\n')}
</td></tr>
${o.kod ? `<tr><td align="center" style="padding:8px 0"><div style="display:inline-block;font-family:Arial,sans-serif;font-size:30px;letter-spacing:8px;color:#f0cf7e;background:#0d0b09;border:1px solid #3a2f24;border-radius:10px;padding:10px 18px">${esc(o.kod)}</div></td></tr>` : ''}
${o.tlacitko ? `<tr><td align="center" style="padding:20px 0">
<a href="${esc(o.tlacitko.url)}" style="display:inline-block;background:#d4a54a;color:#1a140c;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:10px;font-family:Arial,sans-serif;font-size:16px">${esc(o.tlacitko.text)}</a>
</td></tr>` : ''}
<tr><td style="font-size:13px;color:#a8987c;line-height:1.5;font-family:Arial,sans-serif">
${esc(o.pata)}${o.tlacitko ? `<br>Pokud tlačítko nefunguje: <a href="${esc(o.tlacitko.url)}" style="color:#f0cf7e">${esc(o.tlacitko.url)}</a>` : ''}
</td></tr>
</table></td></tr></table></body></html>`;
}
