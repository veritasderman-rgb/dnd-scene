/**
 * Aditivní migrace: sídlo družiny (jeden dokument na kampaň).
 * Nic nemaže, lze spouštět opakovaně:  npx tsx scripts/migrace-sidlo.ts
 */
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

await sql`CREATE TABLE IF NOT EXISTS sidla (
  kampan_id text PRIMARY KEY REFERENCES kampane(id) ON DELETE CASCADE,
  data jsonb NOT NULL,
  verze integer NOT NULL DEFAULT 1,
  vytvoreno timestamptz NOT NULL DEFAULT now(),
  upraveno timestamptz NOT NULL DEFAULT now()
)`;

const r = (await sql`SELECT count(*)::int AS n FROM sidla`) as { n: number }[];
console.log(`Hotovo. Sídel: ${r[0].n}.`);
