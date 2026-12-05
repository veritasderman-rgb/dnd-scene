/**
 * Lokální běh funkcí z /api bez Vercelu: `npm run dev` spustí tohle na :8787 a Vite na to proxuje /api.
 */
import 'dotenv/config';
import { config } from 'dotenv';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';

config({ path: '.env.local' });

const moduly: Record<string, () => Promise<Record<string, (req: Request) => Promise<Response>>>> = {
  stoly: () => import('../api/stoly.js'),
  stul: () => import('../api/stul.js'),
  poll: () => import('../api/poll.js'),
  upload: () => import('../api/upload.js'),
  mapa: () => import('../api/mapa.js'),
  knihovna: () => import('../api/knihovna.js'),
  bestiar: () => import('../api/bestiar.js'),
  export: () => import('../api/export.js'),
  hraci: () => import('../api/hraci.js'),
  kampane: () => import('../api/kampane.js'),
  ucet: () => import('../api/ucet.js'),
};

createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost:8787'}`);
    const nazev = url.pathname.replace(/^\/api\//, '').replace(/\/$/, '');
    const nacist = moduly[nazev];
    if (!nacist) {
      res.writeHead(404).end('{"chyba":"Neznámá cesta"}');
      return;
    }
    const mod = await nacist();
    const handler = mod[req.method || 'GET'];
    if (!handler) {
      res.writeHead(405).end('{"chyba":"Metoda není povolená"}');
      return;
    }
    const maTelo = req.method !== 'GET' && req.method !== 'HEAD';
    const request = new Request(url, {
      method: req.method,
      headers: req.headers as Record<string, string>,
      body: maTelo ? (Readable.toWeb(req) as ReadableStream) : undefined,
      // @ts-expect-error Node potřebuje duplex pro streamované tělo
      duplex: 'half',
    });
    const odpoved = await handler(request);
    res.writeHead(odpoved.status, Object.fromEntries(odpoved.headers));
    res.end(Buffer.from(await odpoved.arrayBuffer()));
  } catch (e) {
    console.error(e);
    res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ chyba: String(e) }));
  }
}).listen(8787, () => console.log('API běží na http://localhost:8787'));
