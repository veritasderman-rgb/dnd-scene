/**
 * Aditivní migrace: účty Pánů jeskyně, relace, jednorázové kódy, limity pokusů, vlastnictví dobrodružství a kampaní,
 * spoluvypravěči, oblíbené položky knihovny po účtech a velikosti souborů (kvóta úložiště).
 * Nic nemaže a nic si nepřivlastňuje (stávající dobrodružství zůstávají bez vlastníka), lze spouštět opakovaně:
 *   npx tsx scripts/migrace-ucty.ts
 */
import { config } from 'dotenv';
import { neon } from '@neondatabase/serverless';

config({ path: '.env.local' });
const sql = neon(process.env.DATABASE_URL!);

await sql`CREATE TABLE IF NOT EXISTS ucty (
  id text PRIMARY KEY,
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  jmeno text NOT NULL DEFAULT '',
  heslo_hash text NULL,
  overen boolean NOT NULL DEFAULT false,
  spravce boolean NOT NULL DEFAULT false,
  ulozeno_bajtu bigint NOT NULL DEFAULT 0,
  limit_bajtu bigint NOT NULL DEFAULT 2147483648,
  vytvoreno timestamptz NOT NULL DEFAULT now(),
  posledni_prihlaseni timestamptz NULL
)`;
await sql`CREATE TABLE IF NOT EXISTS relace (
  token_hash text PRIMARY KEY,
  ucet_id text NOT NULL REFERENCES ucty(id) ON DELETE CASCADE,
  vytvoreno timestamptz NOT NULL DEFAULT now(),
  vyprsi timestamptz NOT NULL,
  zarizeni text NOT NULL DEFAULT ''
)`;
await sql`CREATE INDEX IF NOT EXISTS relace_ucet_idx ON relace (ucet_id)`;
await sql`CREATE TABLE IF NOT EXISTS ucet_kody (
  hash text PRIMARY KEY,
  ucet_id text NULL REFERENCES ucty(id) ON DELETE CASCADE,
  email text NOT NULL,
  ucel text NOT NULL CHECK (ucel IN ('prihlaseni', 'overeni', 'heslo', 'pozvanka')),
  vyprsi timestamptz NOT NULL,
  pouzito timestamptz NULL,
  vytvoreno timestamptz NOT NULL DEFAULT now()
)`;
await sql`CREATE INDEX IF NOT EXISTS ucet_kody_email_idx ON ucet_kody (email)`;
await sql`CREATE TABLE IF NOT EXISTS pokusy (klic text NOT NULL, cas timestamptz NOT NULL DEFAULT now())`;
await sql`CREATE INDEX IF NOT EXISTS pokusy_klic_idx ON pokusy (klic, cas)`;

// vlastník: NULL = původní dobrodružství/kampaň bez účtu (platí staré chování s APP_PIN)
await sql`ALTER TABLE stoly ADD COLUMN IF NOT EXISTS vlastnik text NULL REFERENCES ucty(id)`;
await sql`ALTER TABLE kampane ADD COLUMN IF NOT EXISTS vlastnik text NULL REFERENCES ucty(id)`;
await sql`CREATE INDEX IF NOT EXISTS stoly_vlastnik_idx ON stoly (vlastnik)`;
await sql`CREATE INDEX IF NOT EXISTS kampane_vlastnik_idx ON kampane (vlastnik)`;

await sql`CREATE TABLE IF NOT EXISTS stul_spravci (
  stul_id text NOT NULL REFERENCES stoly(id) ON DELETE CASCADE,
  ucet_id text NOT NULL REFERENCES ucty(id) ON DELETE CASCADE,
  pridano timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (stul_id, ucet_id)
)`;
await sql`CREATE INDEX IF NOT EXISTS stul_spravci_ucet_idx ON stul_spravci (ucet_id)`;
// pozvánky spoluvypravěčů na e-mail, který zatím nemá účet (převedou se po ověření e-mailu)
await sql`CREATE TABLE IF NOT EXISTS stul_pozvanky (
  stul_id text NOT NULL REFERENCES stoly(id) ON DELETE CASCADE,
  email text NOT NULL,
  pozval text NULL REFERENCES ucty(id) ON DELETE CASCADE,
  vytvoreno timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (stul_id, email)
)`;
await sql`CREATE INDEX IF NOT EXISTS stul_pozvanky_email_idx ON stul_pozvanky (email)`;

await sql`CREATE TABLE IF NOT EXISTS knihovna_ucet (
  ucet_id text NOT NULL REFERENCES ucty(id) ON DELETE CASCADE,
  knihovna_id bigint NOT NULL,
  oblibena boolean NOT NULL DEFAULT false,
  pouzito_kdy timestamptz NULL,
  PRIMARY KEY (ucet_id, knihovna_id)
)`;

// velikost nahraných souborů (bajty) kvůli kvótě; starší řádky mají 0 (u map je velikost v podklad->'velikost')
for (const t of ['sceny', 'zvuky', 'zetony', 'handouty']) {
  await sql.query(`ALTER TABLE ${t} ADD COLUMN IF NOT EXISTS velikost bigint NOT NULL DEFAULT 0`);
}

const r = (await sql`SELECT (SELECT count(*)::int FROM ucty) AS ucty, (SELECT count(*)::int FROM stoly WHERE vlastnik IS NULL) AS bez`) as { ucty: number; bez: number }[];
console.log(`Hotovo. Účtů: ${r[0].ucty}, dobrodružství bez vlastníka: ${r[0].bez}.`);
