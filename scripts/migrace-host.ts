/**
 * Aditivní migrace: účty hostů (zkoušení bez registrace): ucty.host. Nic nemaže, lze spouštět opakovaně:
 *   npx tsx scripts/migrace-host.ts
 */
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

await sql`ALTER TABLE ucty ADD COLUMN IF NOT EXISTS host boolean NOT NULL DEFAULT false`;
await sql`CREATE INDEX IF NOT EXISTS ucty_host_idx ON ucty (posledni_prihlaseni) WHERE host`;
console.log('Hotovo: ucty.host');
