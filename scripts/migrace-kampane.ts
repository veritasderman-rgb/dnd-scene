/**
 * Aditivní migrace: kampaně nad dobrodružstvími (družina putuje mezi dobrodružstvími).
 * Nic nemaže, lze spouštět opakovaně:  npx tsx scripts/migrace-kampane.ts
 */
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

await sql`CREATE TABLE IF NOT EXISTS kampane (
  id text PRIMARY KEY,
  nazev text NOT NULL,
  popis text NOT NULL DEFAULT '',
  aktivni_stul text NULL REFERENCES stoly(id) ON DELETE SET NULL,
  vytvoreno timestamptz NOT NULL DEFAULT now(),
  upraveno timestamptz NOT NULL DEFAULT now()
)`;
await sql`ALTER TABLE stoly ADD COLUMN IF NOT EXISTS kampan_id text NULL REFERENCES kampane(id) ON DELETE SET NULL`;
await sql`ALTER TABLE ucastnici ADD COLUMN IF NOT EXISTS kampan_id text NULL`;
await sql`CREATE INDEX IF NOT EXISTS stoly_kampan_idx ON stoly (kampan_id)`;
await sql`CREATE INDEX IF NOT EXISTS ucastnici_kampan_idx ON ucastnici (kampan_id)`;

const r = (await sql`SELECT (SELECT count(*)::int FROM kampane) AS kampane, (SELECT count(*)::int FROM stoly) AS stoly`) as { kampane: number; stoly: number }[];
console.log(`Hotovo. Kampaní: ${r[0].kampane}, dobrodružství: ${r[0].stoly}.`);
