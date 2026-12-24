import { beforeEach, describe, expect, it, vi } from 'vitest';

const mapa = { id: 7, stulId: 'stul-a', tokeny: [{ id: 't1', skryty: true }, { id: 't2' }] };
let jePj = false;

vi.mock('./_lib.js', async (original) => ({
  ...(await original<typeof import('./_lib.js')>()),
  nacistMapu: async () => mapa,
  sql: () => async () => [{ vlastnik: 'ucet-1' }],
  smiVidetVse: async () => jePj,
}));

const { GET } = await import('./mapa.js');
const nacist = (dotaz: string) => GET(new Request(`https://x.test/api/mapa?${dotaz}`));

describe('GET /api/mapa', () => {
  beforeEach(() => {
    jePj = false;
  });

  it('bez přístupu PJ a bez id dobrodružství mapu nevydá', async () => {
    expect((await nacist('id=7')).status).toBe(404);
    expect((await nacist('id=7&stul=jiny')).status).toBe(404);
  });

  it('televize s id dobrodružství dostane veřejnou podobu', async () => {
    const r = await nacist('id=7&stul=stul-a');
    expect(r.status).toBe(200);
    expect((await r.json()).tokeny.map((t: { id: string }) => t.id)).toEqual(['t2']);
  });

  it('PJ dostane celou mapu i bez id dobrodružství', async () => {
    jePj = true;
    expect((await (await nacist('id=7')).json()).tokeny).toHaveLength(2);
  });
});
