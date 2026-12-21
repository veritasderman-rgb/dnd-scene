import { createHash, timingSafeEqual } from 'node:crypto';
import type { NeonQueryFunction } from '@neondatabase/serverless';

/**
 * Atomické limity nad Postgresem: počítadlo pokusů, pokusy o PIN a rezervace místa v úložišti.
 *
 * Připojení přes HTTP neumí interaktivní transakce, proto se rozhoduje přímo v SQL. Transakce je vždy dvojice příkazů:
 * nejdřív zámek, pak podmíněný zápis. Musí to být dva příkazy a READ COMMITTED – druhý pak dostane nový snímek dat
 * a vidí, co mezitím zapsal ten, kdo zámek držel před ním.
 */
export type Db = NeonQueryFunction<false, false>;
const IZOLACE = { isolationLevel: 'ReadCommitted' } as const;

/* ---------------------------------------------------------------- obecné počítadlo pokusů */

/** Zapíše pokus, jen když je v okně volno; true = zapsáno, false = limit je vyčerpaný. */
export async function zapsatPokus(db: Db, klic: string, max: number, oknoSekund: number): Promise<boolean> {
  const [, zapsano] = await db.transaction([
    db`SELECT pg_advisory_xact_lock(hashtextextended(${klic}, 0))`,
    db`INSERT INTO pokusy (klic) SELECT ${klic}::text
      WHERE (SELECT count(*) FROM pokusy WHERE klic = ${klic} AND cas > now() - make_interval(secs => ${oknoSekund})) < ${max}::int
      RETURNING klic`,
  ], IZOLACE);
  return zapsano.length > 0;
}

/* ---------------------------------------------------------------- kvóta úložiště */

/** Přičte bajty vlastníkovi dobrodružství, jen když se vejdou do limitu. Jeden UPDATE: souběžný počká na řádek a podmínku vyhodnotí znovu. */
export async function rezervovatMisto(db: Db, stulId: string, bajtu: number): Promise<boolean> {
  const r = await db`
    UPDATE ucty SET ulozeno_bajtu = ulozeno_bajtu + ${bajtu}::bigint
    WHERE id = (SELECT vlastnik FROM stoly WHERE id = ${stulId}) AND ulozeno_bajtu + ${bajtu}::bigint <= limit_bajtu
    RETURNING id`;
  return r.length > 0;
}

/** Vrátí rezervaci, když se soubor nepodařilo uložit. */
export async function uvolnitMisto(db: Db, stulId: string, bajtu: number): Promise<void> {
  await db`UPDATE ucty SET ulozeno_bajtu = greatest(ulozeno_bajtu - ${bajtu}::bigint, 0) WHERE id = (SELECT vlastnik FROM stoly WHERE id = ${stulId})`;
}

/* ---------------------------------------------------------------- pokusy o PIN */

export interface PravidloPin {
  /** po kolikátém špatném pokusu v okně přijde první zámek */
  pokusu: number;
  /** délka prvního zámku; každý další špatný pokus ji zdvojnásobí */
  prvniZamek: number;
  /** nejdelší zámek */
  maxZamek: number;
}

/** Za jak dlouho se zapomínají špatné pokusy (sekundy). */
export const OKNO_PIN = 3600;
export const PIN_IP: PravidloPin = { pokusu: 5, prvniZamek: 30, maxZamek: 900 };
/** Na jedno dobrodružství ze všech sítí dohromady: volnější, aby cizí pokusy nezamykaly vypravěče moc snadno ani nadlouho. */
export const PIN_CIL: PravidloPin = { pokusu: 20, prvniZamek: 30, maxZamek: 300 };

/** Zámek v sekundách po n-tém špatném pokusu v okně. */
export function zamekPoPokusu(n: number, p: PravidloPin): number {
  return n < p.pokusu ? 0 : Math.min(p.prvniZamek * 2 ** (n - p.pokusu), p.maxZamek);
}

/** Zámky po 1., 2., … pokusu až po nejdelší; pro další pokusy platí poslední hodnota (v SQL se do pole sahá počtem pokusů). */
export function tabulkaZamku(p: PravidloPin): number[] {
  const t: number[] = [];
  do t.push(zamekPoPokusu(t.length + 1, p)); while (t[t.length - 1] < p.maxZamek);
  return t;
}

/** Porovnání v konstantním čase; díky otisku neprozradí ani délku PINu. */
export function stejnyPin(a: string, b: string): boolean {
  const otisk = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(otisk(a), otisk(b));
}

/**
 * Pokus se zapíše PŘED vyhodnocením PINu, takže ani dávka souběžných požadavků nezkusí víc PINů, než pravidla dovolí.
 * cekat > 0 = zamčeno (nic se nezapsalo). Zámky se berou vždy v pořadí IP → cíl, takže se transakce nezablokují navzájem.
 */
async function rezervovatPokusPin(db: Db, klicIp: string, klicCil: string): Promise<{ cekat: number; cas: string }> {
  const [, , r] = await db.transaction([
    db`SELECT pg_advisory_xact_lock(hashtextextended(${klicIp}, 0))`,
    db`SELECT pg_advisory_xact_lock(hashtextextended(${klicCil}, 0))`,
    // clock_timestamp(): now() je začátek transakce, tedy ještě před čekáním na zámek
    db`WITH hodiny AS MATERIALIZED (SELECT clock_timestamp() AS ted),
      pravidla (klic, zamky) AS (VALUES (${klicIp}::text, ${tabulkaZamku(PIN_IP)}::int[]), (${klicCil}::text, ${tabulkaZamku(PIN_CIL)}::int[])),
      stav AS (
        SELECT p.klic, p.zamky, count(x.cas)::int AS n, max(x.cas) AS posledni
        FROM pravidla p CROSS JOIN hodiny h
        LEFT JOIN pokusy x ON x.klic = p.klic AND x.cas > h.ted - make_interval(secs => ${OKNO_PIN})
        GROUP BY p.klic, p.zamky),
      cekani AS (
        SELECT greatest(0, coalesce(max(CASE WHEN s.n = 0 THEN 0
          ELSE s.zamky[least(s.n, cardinality(s.zamky))] - extract(epoch FROM h.ted - s.posledni) END), 0)) AS s
        FROM stav s CROSS JOIN hodiny h),
      zapis AS (
        INSERT INTO pokusy (klic, cas) SELECT p.klic, h.ted FROM pravidla p CROSS JOIN hodiny h WHERE (SELECT s FROM cekani) = 0 RETURNING klic)
      SELECT ceil((SELECT s FROM cekani))::int AS cekat, (SELECT ted FROM hodiny)::text AS cas, (SELECT count(*) FROM zapis)::int AS zapsano`,
  ], IZOLACE);
  return r[0] as { cekat: number; cas: string };
}

export type VysledekPin = { stav: 'ok' } | { stav: 'spatny' } | { stav: 'zamceno'; cekat: number };

/**
 * Už vyhodnocené dvojice síť + PIN (paměť jedné instance). Prohlížeč posílá uložený PIN s každým požadavkem: správný tak
 * nestojí zápis do databáze a nezamkne ho cizí hádání, stejný špatný PIN se počítá jen jednou. Útočníkovi to nic nedává –
 * odpověď na tento PIN už zná. PIN je pro celou aplikaci jeden, proto v klíči není dobrodružství.
 */
const pamet = new Map<string, { do: number; vysledek: Promise<VysledekPin> }>();
const PAMET_MS = 10 * 60_000;
const PAMET_MAX = 5000;

export function zkusitPin(db: () => Db, zadany: string, spravny: string, ip: string, cil: string): Promise<VysledekPin> {
  const klic = createHash('sha256').update(JSON.stringify([ip, zadany, spravny])).digest('hex');
  const ted = Date.now();
  const znamy = pamet.get(klic);
  if (znamy && znamy.do > ted) return znamy.vysledek;
  if (pamet.size >= PAMET_MAX) pamet.clear();

  const vysledek = vyhodnotit(db(), zadany, spravny, `pin-ip:${ip}`, `pin-cil:${cil.slice(0, 80)}`);
  const zaznam = { do: ted + PAMET_MS, vysledek };
  pamet.set(klic, zaznam);
  const zapomenout = () => { if (pamet.get(klic) === zaznam) pamet.delete(klic); };
  vysledek.then((v) => { if (v.stav === 'zamceno') zapomenout(); }, zapomenout);
  return vysledek;
}

async function vyhodnotit(db: Db, zadany: string, spravny: string, klicIp: string, klicCil: string): Promise<VysledekPin> {
  const { cekat, cas } = await rezervovatPokusPin(db, klicIp, klicCil);
  if (cekat > 0) return { stav: 'zamceno', cekat };
  if (!stejnyPin(zadany, spravny)) return { stav: 'spatny' };
  // správný PIN: síti se počítadlo vynuluje, u cíle zmizí jen tento pokus (cizí špatné pokusy zůstanou)
  await db`DELETE FROM pokusy WHERE klic = ${klicIp} OR (klic = ${klicCil} AND cas = ${cas}::timestamptz)`
    .catch((err) => console.error('Úklid pokusů po správném PINu selhal', err));
  return { stav: 'ok' };
}

/** „30 s“, „2 min“ */
export function cekaniText(sekund: number): string {
  return sekund < 60 ? `${sekund} s` : `${Math.ceil(sekund / 60)} min`;
}
