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

- Frontend: Vite + React + TypeScript (`src/`). Cesty: `/` domů, `/tv/:id` obrazovka, `/ovladac/:id` ovladač.
- API: Vercel Functions v adresáři `api/` (handlery nad Web `Request` a `Response`), region fra1.
- Data: Neon Postgres. Tabulky `stoly` (stav jako jsonb a verze), `sceny`, `zvuky` a `udalosti` (jednorázové události).
- Soubory: Neon Object Storage (kompatibilní s S3), veřejně čitelný bucket `media`. Obrázky se před odesláním v prohlížeči zmenší na JPEG o maximální straně 2560 px. Limit je zhruba 4 MB na soubor.
- Synchronizace: televize dotazuje `/api/poll` každých 0,6 s, ovladač každých 1,5 s. Změna stavu zvýší verzi, události se doručují 20 s. Možné budoucí vylepšení je Neon Realtime.

## Proměnné prostředí

| Proměnná | Význam |
|---|---|
| `DATABASE_URL` | Připojení k Neon Postgres |
| `S3_ENDPOINT` | Endpoint objektového úložiště |
| `S3_REGION` | Region úložiště |
| `S3_BUCKET` | Název bucketu (`media`) |
| `S3_ACCESS_KEY_ID` | Přístupový klíč |
| `S3_SECRET_ACCESS_KEY` | Tajný klíč |
| `APP_PIN` | Volitelné. Pokud je nastaveno, ovladač a seznam stolů vyžadují PIN. Televize funguje i bez něj. |

Vzor hodnot je v souboru `.env.example`.

## Vývoj

```
npm install
cp .env.example .env.local   # doplnit hodnoty
npm run dev                  # Vite na :5173 + lokální API na :8787
npm run build
```

## Databázové schéma

```sql
CREATE TABLE stoly (id text PRIMARY KEY, nazev text NOT NULL, stav jsonb NOT NULL DEFAULT '{}'::jsonb, verze integer NOT NULL DEFAULT 1, vytvoreno timestamptz NOT NULL DEFAULT now(), upraveno timestamptz NOT NULL DEFAULT now());
CREATE TABLE sceny (id bigserial PRIMARY KEY, stul_id text NOT NULL REFERENCES stoly(id) ON DELETE CASCADE, klic text NOT NULL, url text NOT NULL, nazev text NOT NULL DEFAULT '', poradi integer NOT NULL DEFAULT 0, sirka integer, vyska integer, vytvoreno timestamptz NOT NULL DEFAULT now());
CREATE INDEX sceny_stul ON sceny(stul_id, poradi, id);
CREATE TABLE zvuky (id bigserial PRIMARY KEY, stul_id text NOT NULL REFERENCES stoly(id) ON DELETE CASCADE, klic text NOT NULL, url text NOT NULL, nazev text NOT NULL, vytvoreno timestamptz NOT NULL DEFAULT now());
CREATE INDEX zvuky_stul ON zvuky(stul_id, id);
CREATE TABLE udalosti (id bigserial PRIMARY KEY, stul_id text NOT NULL REFERENCES stoly(id) ON DELETE CASCADE, typ text NOT NULL, data jsonb NOT NULL DEFAULT '{}'::jsonb, vytvoreno timestamptz NOT NULL DEFAULT now());
CREATE INDEX udalosti_stul ON udalosti(stul_id, id);
```

## Bezpečnost

- ID stolů jsou náhodné desetiznakové kódy. Kdo zná odkaz, může si televizi prohlížet.
- Ovládání chraň nastavením `APP_PIN`.
- Nahrané soubory jsou čitelné veřejně podle URL. Do nahrávání nedávej nic citlivého.
