import { beforeEach, describe, expect, it, vi } from 'vitest';

let dotazy: string[] = [];
let prihlaseny: { id: string } | null = null;
let overen = false;

vi.mock('./_lib.js', async (original) => ({
  ...(await original<typeof import('./_lib.js')>()),
  overitPuvod: () => null,
  prekrocenLimit: async () => false,
  ucetZPozadavku: async () => prihlaseny,
  sql: () => async (casti: TemplateStringsArray) => {
    const text = casti.join('?').replace(/\s+/g, ' ').trim();
    dotazy.push(text);
    if (text.startsWith('UPDATE ucet_kody') && text.includes('RETURNING')) return [{ ucetId: 'ucet-1', email: 'a@x.test', ucel: 'overeni' }];
    if (text.includes('heslo_hash = NULL')) return overen ? [] : [{ id: 'ucet-1' }];
    if (text.includes('RETURNING email, overen')) return [{ email: 'a@x.test', overen: true }];
    return [];
  },
}));

const { POST } = await import('./ucet.js');
const overit = () =>
  POST(new Request('https://x.test/api/ucet?akce=overit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ akce: 'overit', token: 'a'.repeat(43) }),
  }));
const zrusilRelace = () => dotazy.some((d) => d.startsWith('DELETE FROM relace WHERE ucet_id'));

describe('ověření e-mailu', () => {
  beforeEach(() => {
    dotazy = [];
    prihlaseny = null;
    overen = false;
  });

  it('z cizího prohlížeče zruší původní heslo a relace', async () => {
    expect((await overit()).status).toBe(200);
    expect(dotazy.some((d) => d.includes('heslo_hash = NULL'))).toBe(true);
    expect(zrusilRelace()).toBe(true);
  });

  it('z prohlížeče přihlášeného k účtu heslo nechá', async () => {
    prihlaseny = { id: 'ucet-1' };
    expect((await overit()).status).toBe(200);
    expect(dotazy.some((d) => d.includes('heslo_hash = NULL'))).toBe(false);
    expect(zrusilRelace()).toBe(false);
  });

  it('už ověřenému účtu relace nechá', async () => {
    overen = true;
    expect((await overit()).status).toBe(200);
    expect(zrusilRelace()).toBe(false);
  });
});
