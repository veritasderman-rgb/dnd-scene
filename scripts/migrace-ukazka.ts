/**
 * Aditivní migrace: příznak ukázkového dobrodružství (stoly.ukazka). Nic nemaže, lze spouštět opakovaně:
 *   npx tsx scripts/migrace-ukazka.ts
 */
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

await sql`ALTER TABLE stoly ADD COLUMN IF NOT EXISTS ukazka boolean NOT NULL DEFAULT false`;
await sql`CREATE INDEX IF NOT EXISTS stoly_ukazka_idx ON stoly (vlastnik) WHERE ukazka`;
console.log('Hotovo: stoly.ukazka');
