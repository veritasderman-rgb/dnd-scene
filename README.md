# DnD scéna

Webová aplikace pro vypravěče D&D. Televize zobrazuje obrázky scén a mapy, na pozadí hraje playlist z YouTube, dokáže zapnout atmosféru (sníh, déšť, bouři, žhavé jiskry, mlhu, magii, popel), jednorázové efekty (blesk, otřes, zásah, výbuch, kouzlo, léčení), syntetizované i nahrané zvukové efekty a textové titulky (název kapitoly, název místa, řeč NPC). Vše se ovládá z iPhonu, iPadu nebo počítače.

## Jak to použít u stolu

1. Na domovské stránce založ stůl (jedna hra nebo kampaň).
2. Na počítači otevři „Televize" v Chromu a klikni na „Spustit scénu". Prohlížeč jinak nepustí zvuk.
3. V Chromu zvol ⋮ → Odeslat… → vyber Chromecast → Zdroje: Odeslat kartu. Stiskni F pro celou obrazovku.
4. Na iPhonu naskenuj QR kód z televize, nebo otevři „Ovladač". Ovládat může víc zařízení najednou.

Omezení:

- Počítač musí zůstat zapnutý a karta s aplikací otevřená po celou dobu vysílání. Starý Chromecast sám od sebe webové stránky neotevře.
- Bez přihlášení k YouTube Premium v tomto Chromu mohou videa na pozadí přehrávat reklamy.
- Některá videa mají zakázané vkládání do jiných stránek. Ta se přeskočí automaticky.

## Architektura

- **Frontend:** Vite + React + TypeScript (`src/`), jednoduchý router podle cesty v `src/App.tsx`, stránky se načítají až podle potřeby. Cesty: `/`, `/tv/:id`, `/ovladac/:id`, `/mapa/:id[/:mapaId]`, `/boj/:id`, `/hrac/:id?k=…`, `/knihovna/:id`, `/bestiar/:id`, `/generator/:id`, `/nastenka/:id`, `/kampan/:id`, `/sidlo/:kampan`, `/navod`, `/ucet`, `/sprava`, `/zasady`.
- **API:** Vercel Functions v `api/` (handlery nad Web `Request` a `Response`), region fra1. `vercel.json` nastavuje bezpečnostní hlavičky a denní cron záloh.

  | Soubor | Obsah |
  |---|---|
  | `stoly.ts`, `stul.ts`, `poll.ts` | dobrodružství („stoly“), změny stavu, události, dotazování |
  | `mapa.ts`, `upload.ts`, `knihovna.ts`, `bestiar.ts` | mapy a pohyb hráčů, nahrávání, knihovna a import, bestiář a kouzla |
  | `hraci.ts`, `kampane.ts`, `ucet.ts`, `export.ts` | hráčské telefony, kampaně, účty a správa, zálohy a obnova |
  | `_lib.ts`, `_limity.ts`, `_posta.ts`, `_ukazka.ts` | sdílené funkce (DB, úložiště, oprávnění), atomické limity a pokusy o PIN, e-maily, ukázka a hostovské účty |

- **Sdílená logika:** typy v `src/types.ts`; výpočty vzdáleností a pohybu v `src/boj/vzdalenost.ts` používá klient i server.
- **Data:** Neon Postgres. **Soubory:** Neon Object Storage (kompatibilní s S3), bucket `media`.
- **Synchronizace:** klienti dotazují `/api/poll` (televize po 0,6 s, ovladač a hráčský telefon po 1,5 s). Změna stavu zvýší verzi stolu, jednorázové události se doručují 20 s.

## Proměnné prostředí

Vzor je v `.env.example`. Hodnoty do repozitáře nepatří.

| Proměnná | Povinná | Význam |
|---|---|---|
| `DATABASE_URL` | ano | připojení k Neon Postgres |
| `S3_ENDPOINT` | ano | endpoint objektového úložiště |
| `S3_BUCKET` | ano | název bucketu |
| `S3_ACCESS_KEY_ID` | ano | přístupový klíč úložiště |
| `S3_SECRET_ACCESS_KEY` | ano | tajný klíč úložiště |
| `S3_REGION` | ne | region úložiště (výchozí `eu-central-1`) |
| `APP_PIN` | ne | PIN pro původní dobrodružství a kampaně bez vlastníka |
| `APP_URL` | ne (v produkci doporučeno) | veřejná adresa pro odkazy v e-mailech a kontrolu původu požadavku |
| `RESEND_API_KEY` | ne | odesílání e-mailů přes Resend; bez něj se neposílají |
| `MAIL_FROM` | ne | odesílatel e-mailů |
| `SPRAVCE_EMAIL` | ne | účet s tímto ověřeným e-mailem je správce aplikace |
| `CRON_SECRET` | pro zálohy | bez něj denní cron záloh požadavek odmítne |

## Spuštění lokálně

```
npm ci
cp .env.example .env.local   # doplnit hodnoty
npm run dev                  # Vite na :5173 + lokální API (scripts/dev-api.ts) na :8787
npm run build                # tsc -b && vite build
```

Potřebuješ Postgres (Neon) se schématem níže a S3 úložiště s veřejně čitelným bucketem.

## Testy

```
npm test            # vitest run
npm run typecheck   # tsc -b
```

Testy jsou vedle zdrojů (`src/**/*.test.ts`, `api/**/*.test.ts`), běží v prostředí Node a nepotřebují databázi ani úložiště. GitHub Actions v repozitáři nastavené nejsou.

## Databázové schéma

**Repozitář neobsahuje kompletní schéma.** Skripty v `scripts/migrace-*.ts` jsou aditivní (dají se spouštět opakovaně) a předpokládají, že základní tabulky už existují. Prázdnou databázi proto jen z repozitáře založit nejde.

Pořadí migrací (`npx tsx scripts/<soubor>`): `migrace-kampane.ts`, `migrace-ucty.ts`, `migrace-knihovna-ux.ts`, `migrace-sprava.ts`, `migrace-host.ts`, `migrace-ukazka.ts`, `migrace-sidlo.ts`. Seedovací skripty `seed-*.ts` plní bestiář, kouzla a knihovnu (dva z nich přidávají i sloupce).

### Tabulky, které zakládají migrace

Přesné typy, omezení a indexy jsou v uvedených skriptech.

| Tabulka | Obsah | Skript |
|---|---|---|
| `kampane` | kampaně (název, popis, aktivní dobrodružství, vlastník) | `migrace-kampane.ts`, `migrace-ucty.ts` |
| `sidla` | sídlo družiny (jeden JSON dokument na kampaň, mění se jen přes `src/sidlo/pravidla.ts`; do záloh dobrodružství se neukládá) | `migrace-sidlo.ts` |
| `ucty` | účty Pánů jeskyně (e-mail, hash hesla, ověření, kvóta, blokace, host) | `migrace-ucty.ts`, `migrace-sprava.ts`, `migrace-host.ts` |
| `relace` | přihlášené relace (hash tokenu, platnost, zařízení) | `migrace-ucty.ts` |
| `ucet_kody` | jednorázové kódy (přihlášení, ověření, heslo, pozvánka) | `migrace-ucty.ts` |
| `pokusy` | počítadlo pokusů pro limity | `migrace-ucty.ts` |
| `stul_spravci`, `stul_pozvanky` | spoluvypravěči a čekající pozvánky | `migrace-ucty.ts` |
| `knihovna_ucet` | oblíbené a naposledy použité položky knihovny po účtech | `migrace-ucty.ts` |
| `zpetna_vazba` | hlášení chyb a nápady | `migrace-sprava.ts` |
| `zalohy` | evidence záloh (soubory leží v úložišti) | `migrace-sprava.ts` |

Migrace dál přidávají sloupce `stoly.kampan_id`, `stoly.vlastnik`, `stoly.ukazka`, `ucastnici.kampan_id`, `velikost` u `sceny`, `zvuky`, `zetony` a `handouty` a v `knihovna` sloupce `oblibena`, `pouzito_kdy`, `kategorie`, `hledani` s triggerem pro hledání.

### Základní tabulky bez definice v repozitáři

`stoly`, `sceny`, `zvuky`, `udalosti` (původní definice):

```sql
CREATE TABLE stoly (id text PRIMARY KEY, nazev text NOT NULL, stav jsonb NOT NULL DEFAULT '{}'::jsonb, verze integer NOT NULL DEFAULT 1, vytvoreno timestamptz NOT NULL DEFAULT now(), upraveno timestamptz NOT NULL DEFAULT now());
CREATE TABLE sceny (id bigserial PRIMARY KEY, stul_id text NOT NULL REFERENCES stoly(id) ON DELETE CASCADE, klic text NOT NULL, url text NOT NULL, nazev text NOT NULL DEFAULT '', poradi integer NOT NULL DEFAULT 0, sirka integer, vyska integer, vytvoreno timestamptz NOT NULL DEFAULT now());
CREATE INDEX sceny_stul ON sceny(stul_id, poradi, id);
CREATE TABLE zvuky (id bigserial PRIMARY KEY, stul_id text NOT NULL REFERENCES stoly(id) ON DELETE CASCADE, klic text NOT NULL, url text NOT NULL, nazev text NOT NULL, vytvoreno timestamptz NOT NULL DEFAULT now());
CREATE INDEX zvuky_stul ON zvuky(stul_id, id);
CREATE TABLE udalosti (id bigserial PRIMARY KEY, stul_id text NOT NULL REFERENCES stoly(id) ON DELETE CASCADE, typ text NOT NULL, data jsonb NOT NULL DEFAULT '{}'::jsonb, vytvoreno timestamptz NOT NULL DEFAULT now());
CREATE INDEX udalosti_stul ON udalosti(stul_id, id);
```

Ostatní tabulky znáš jen z dotazů v kódu. Sloupce níže jsou z nich odvozené, typy a omezení nejsou ověřené:

| Tabulka | Sloupce používané kódem |
|---|---|
| `sceny` (navíc) | `typ`, `youtube_id`, `video`, `video_klic`, `velikost` |
| `mapy` | `id`, `stul_id`, `nazev`, `podklad`, `mrizka`, `mlha`, `tokeny`, `pohled`, `steny`, `dynamika`, `doplnky`, `verze`, `upraveno` |
| `zetony` | `id`, `stul_id`, `nazev`, `url`, `klic`, `kategorie`, `velikost` |
| `handouty` | `id`, `stul_id`, `nazev`, `url`, `klic`, `text`, `poradi`, `velikost` |
| `ucastnici` | `id`, `stul_id`, `kampan_id`, `jmeno`, `postava`, `email`, `klic`, `barva`, `portret`, `zeton`, `citat`, `popis`, `bonusy`, `kouzla`, `pozvano` |
| `nepratele` | `id`, `stul_id`, `nazev`, `zaklad`, `uprava`, `staty`, `obrazek`, `kategorie`, `poznamky` |
| `npc` | `id`, `stul_id`, `jmeno`, `obrazek`, `klic`, `popis`, `vztah`, `poznamky`, `nepritel_id`, `poradi` |
| `presety`, `cutsceny`, `scenare`, `sady_nepratel` | `id`, `stul_id`, `nazev` a podle typu `ikona`, `data`, `kroky`, `polozky`, `poradi` |
| `zahady` | `id`, `stul_id`, `nazev`, `typ`, `zadani`, `napovedy`, `reseni`, `obrazek`, `poznamky`, `poradi` |
| `denik` | `id`, `stul_id`, `cas`, `typ`, `text`, `data` |
| `zapisky`, `zpravy` | `id`, `stul_id`, `ucastnik_id`, `text`, `vytvoreno`; `zapisky.autor`, `zpravy.precteno` |
| `nastenky` | `stul_id`, `data`, `verze` |
| `bestiar` | `id`, `klic`, `nazev`, `nazev_cz`, `typ`, `velikost`, `cr`, `ac`, `hp`, `hp_vzorec`, `staty`, `prostredi`, `zdroj`, `zdroj_klic`, `licence` |
| `kouzla` | `id`, `klic`, `nazev`, `nazev_cz`, `uroven`, `skola`, `data`, `zdroj`, `licence` |
| `knihovna` | `id`, `druh`, `nazev`, `url`, `nahled`, `zdroj`, `autor`, `licence`, `stitky`, `mrizka`, `data`, `skryta` a sloupce z migrace |

## Bezpečnost

### Přístup

- Dobrodružství s účtem spravuje vlastník a spoluvypravěči. Hesla se ukládají jako scrypt, relace jako cookie `HttpOnly; Secure; SameSite=Lax` (v databázi jen SHA-256 tokenu). Na localhostu se `Secure` vynechává.
- Požadavky, které něco mění, kontrolují `Origin` a `Sec-Fetch-Site`.
- Původní dobrodružství bez vlastníka chrání jen `APP_PIN`. Bez něj je může spravovat každý, kdo zná ID.
- Pokusy o `APP_PIN` jsou omezené (tabulka `pokusy`, okno 1 hodina). Z jedné sítě (IPv4, u IPv6 celá /64): po 5. špatném pokusu zámek 30 s, každý další ho zdvojnásobí, nejvýš 15 minut. Na jedno dobrodružství nebo kampaň ze všech sítí dohromady: po 20. pokusu 30 s, nejvýš 5 minut. V zámku vrací API 429 s `Retry-After` i na správný PIN. Kdo PIN správně zadal v posledních 10 minutách, toho cizí pokusy většinou nezamknou (pamatuje si to jen běžící instance).
- S nastaveným `APP_PIN` odpoví neexistující dobrodružství nebo kampaň stejně jako špatný PIN.
- IP pro limit PINu se bere z `x-vercel-forwarded-for`, jen když je nastavená systémová proměnná `VERCEL`. Jinak mají všichni společné počítadlo. Na Vercelu proto musí být zapnuté zpřístupnění systémových proměnných.
- ID stolu je náhodný desetiznakový kód. Kdo zná odkaz, vidí televizi. U dobrodružství s vlastníkem dostane nepřihlášený klient veřejnou podobu stavu (bez řešení záhad, poznámek, statbloků a skrytých žetonů).
- Hráčský klíč je součástí odkazu (`?k=`), zacházej s ním jako s heslem.
- Registrace, přihlášení, e-maily, ověřovací kódy, zpětná vazba a zakládání hostů mají limit pokusů.

### Nahrávání souborů (`POST /api/upload`)

- Jen JPEG, PNG, WebP a zvuk MP3, M4A, AAC, WAV, OGG. **SVG se nahrát nedá** (aplikace ho před nahráním převádí na PNG nebo JPEG).
- Obsah musí podle magických bajtů odpovídat ohlášenému typu.
- Nejvýš 4,3 MB na soubor. Obrázky prohlížeč před odesláním zmenšuje na nejvýš 2560 px.
- Rozměry se čtou ze souboru; hodnoty od klienta jsou jen záloha (celá čísla 1–20 000).

### Import z odkazu a z knihovny (`api/knihovna.ts`)

- Jen `https` na výchozím portu, bez přihlašovacích údajů v adrese, jen na veřejné IP adresy (ochrana proti SSRF).
- Nejvýš 3 přesměrování (každý cíl se znovu ověřuje), 15 s a 25 MB; velikost se hlídá při čtení.
- Typ určuje obsah souboru. Obrázky: PNG, JPEG, WebP, GIF, SVG. SVG se ukládá s `Content-Disposition: attachment`, takže se při přímém otevření nevykreslí.
- Zvuk z knihovny: stejné formáty jako u nahrávání; když server ohlásí jiný známý typ, soubor se odmítne.
- Odkazy na YouTube se nestahují, uloží se jen ID videa.

### Známá omezení

- **DNS rebinding:** `fetch` si jméno po kontrole přeloží znovu, adresa se mezi tím může změnit.
- Nahrané a importované soubory jsou veřejně čitelné podle URL. Nenahrávej nic citlivého. Zálohy leží ve stejném bucketu pod dlouhým náhodným klíčem a aplikace je vydává jen přes API.
- Místo v kvótě se zabírá atomicky před uložením souboru. Přepočet spuštěný během nahrávání (například mazání scény) ale o rozpracovaném souboru neví a jeho místo na chvíli uvolní. Když funkce spadne uprostřed nahrávání, zůstane místo zabrané do dalšího přepočtu.
- `APP_PIN` je jeden pro celou aplikaci. Útočník s mnoha adresami může střídat i cíle, proto zvol dlouhý PIN (aspoň 8 znaků). Kdo zná ID dobrodružství, může ho cizími pokusy na chvíli zamknout.
- Obnova ze zálohy nehlídá počet dobrodružství hosta.
- Obnova ze zálohy (`POST /api/export`) přebírá odkazy na soubory z nahraného JSON bez kontroly obsahu.
- Chybí hlavička Content-Security-Policy.
