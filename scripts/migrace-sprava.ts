/**
 * Aditivní migrace: blokování účtů (správa), zpětná vazba / hlášení chyb a automatické zálohy dobrodružství.
 * Nic nemaže, lze spouštět opakovaně:
 *   npx tsx scripts/migrace-sprava.ts
 */
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

await sql`ALTER TABLE ucty ADD COLUMN IF NOT EXISTS blokovan boolean NOT NULL DEFAULT false`;
// hosté (vyzkoušení bez registrace) – sloupec zakládá i migrace ukázky, tady jen pro jistotu (idempotentní)
await sql`ALTER TABLE ucty ADD COLUMN IF NOT EXISTS host boolean NOT NULL DEFAULT false`;

await sql`CREATE TABLE IF NOT EXISTS zpetna_vazba (
  id bigserial PRIMARY KEY,
  ucet_id text NULL REFERENCES ucty(id) ON DELETE SET NULL,
  typ text NOT NULL CHECK (typ IN ('chyba', 'napad', 'dotaz')),
  text text NOT NULL,
  kontext jsonb NOT NULL DEFAULT '{}'::jsonb,
  kontakt text NULL,
  vytvoreno timestamptz NOT NULL DEFAULT now(),
  vyrizeno boolean NOT NULL DEFAULT false
)`;
await sql`CREATE INDEX IF NOT EXISTS zpetna_vazba_vytvoreno_idx ON zpetna_vazba (vytvoreno DESC)`;

await sql`CREATE TABLE IF NOT EXISTS zalohy (
  id bigserial PRIMARY KEY,
  stul_id text NOT NULL REFERENCES stoly(id) ON DELETE CASCADE,
  vytvoreno timestamptz NOT NULL DEFAULT now(),
  druh text NOT NULL CHECK (druh IN ('auto', 'rucni')),
  velikost bigint NOT NULL DEFAULT 0,
  klic text NOT NULL,
  verze_stolu int NOT NULL DEFAULT 0,
  popis text NOT NULL DEFAULT ''
)`;
await sql`CREATE INDEX IF NOT EXISTS zalohy_stul_idx ON zalohy (stul_id, druh, vytvoreno DESC)`;

console.log('Migrace správy, zpětné vazby a záloh hotová.');
