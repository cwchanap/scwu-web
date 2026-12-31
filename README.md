# SCWU Web MVP

Browser fighting-game prototype rebuilt from reverse-engineered data of the Windows game SCWU: 45 fighters (Ryuko … RARIO, TRAINING), plus five authored fighters on a recovered fighter's data (SHUWA, DELTA and SAIBA on Ryuko's and TOPPA on Chung's with drawings of their own, 5-TIMES on 3-TIMES's, in his drawings with the Commander's colours), on 18 original stages and eight B.R. stages with their own music, behind the original's title, character select, story mode and continue screens, plus free practice, Vs. CPU and local two-player VS. Each fighter's moves play from their own recovered action scripts and command table. Keyboard, touch and standard-mapped gamepads share one input pipeline. Built with TypeScript, Svelte 5, Phaser 4, Vite and Vitest.

## Run

Use Bun 1.3.9+ and Node 24.12+ for the tooling CLIs. A fresh checkout can run the fast checks without game data.

```sh
bun install
bun run test:fast
```

`bun install` installs Husky's pre-commit hook. It runs formatting checks, ESLint and `test:fast` on every commit. The fast suite uses one Vitest worker and only the files listed in `vitest.fast.config.ts`. It covers input, cheats, pack parsing, achievement toasts, menu contrast, the art storage guard, the hook and configuration.

For development and full local validation, install Python 3.10+ and pull the hand-off, `scwu-web-handoff/research/` (the original game's extracted files and the Python parsers), from DVC: with the pinned DVC tools and Drive access set up as in `AGENTS.md` ("Assets in DVC"), run `bun run assets:pull` (the hand-off and the game art under `art/*/game/`, which DVC keeps too). The browser needs no Python, Windows runtime, original executable or backend.

```sh
bun run dev      # exports the needed art, then serves on localhost
bun run assets   # export art/JSON/fixtures before full tests and type checking
bun run test     # Vitest (not `bun test`, which runs Bun's own runner)
bun run test:watch
bun run check    # svelte-check + tsc
bun run validate # assets, format, ESLint, types, Vitest
bun run build    # assets, types, production build
bun run preview  # serve the production build
bun run e2e      # Playwright suites; the web server builds dedicated dist-e2e-* bundles (run assets first)
```

`bun run assets` skips the export while its script, the handoff and the DOM-named art paths are unchanged and its output is intact. A half-finished or modified export re-runs.

Full tests, watch mode and coverage default to two workers because each game worker loads its own copy of the roster. When running several agents or short on memory, use `bun run test --maxWorkers=1` or `bun run test:watch --maxWorkers=1`.

Run `bun run validate` with `CI` unset for the full local gate, including type checking and the pack, PNG and Python handoff tests. CI runs the same export, then `CI=true` tests that skip the checks needing the original files.

## Deploy to Cloudflare

The Worker serves `dist/` and handles the sign-in API with a D1 binding (`wrangler.jsonc`). The art and audio live in a public R2 bucket by the owner's choice, and the page loads them from `VITE_ASSET_BASE` + `assets/` (`src/game/assetBase.ts`; unset, from this site's own `/assets/`). On every push to main, CI's `publish` job mirrors the export into the bucket (`scripts/upload_r2.sh`, see CI), including `src/game/generated/` as `generated.tar.gz`: Cloudflare's build has no hand-off, so `bun run build` (`scripts/build.sh`) downloads that when `WORKERS_CI` is set. Pull requests publish nothing.

One-time setup:

1. Create an R2 bucket with a public URL (a custom domain; `r2.dev` is rate-limited).
2. Allow cross-origin reads for WebGL: `wrangler r2 bucket cors set <bucket> --file scripts/r2_cors.json`.
3. Create an R2 API token with Object Read & Write, put its keys in the gitignored `.env` (or export them). CI publishes from then on; to publish by hand from a clean, committed checkout with the hand-off pulled (needs the AWS CLI and the DVC venv active; `DRY_RUN=1` prints the plan only):

   ```sh
   printf '%s\n' R2_ACCOUNT_ID=... R2_BUCKET=... AWS_ACCESS_KEY_ID=... AWS_SECRET_ACCESS_KEY=... > .env
   bun run upload:r2   # re-runs the export first if it is stale
   ```

4. Let CI export and publish: add the repository secrets `R2_ACCOUNT_ID`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` (Settings → Secrets and variables → Actions), the same values as step 3, and `GDRIVE_CREDENTIALS_DATA`, a Google service-account key (JSON) that CI's DVC uses to pull the hand-off; share the DVC Drive folder with its `client_email` as a viewer (`AGENTS.md`, "Assets in DVC"). A service account cannot write to a personal Drive, so pushes to DVC stay on a person's own sign-in. Add `GDRIVE_CREDENTIALS_DATA` to the Dependabot secrets too, or Dependabot's pull requests cannot export.

5. In the Cloudflare dashboard, create a Worker named `scwu-web` from this repo. Keep the default build command (`bun run build`) and deploy command (`npx wrangler deploy`), and add the build variable `VITE_ASSET_BASE` set to the bucket's public URL.

**Release gate: apply the migration before the deploy.** `wrangler deploy` publishes the Worker; it never applies D1 migrations. Without `migrations/0002_achievements.sql`, sign-in and `/api/me` stay up with empty unlocks but the achievement routes answer a generic 500 and no progress can be read or written. Before merging a change that ships this Worker, apply and verify the migration on production (the merge triggers the deploy):

```sh
bunx wrangler d1 migrations apply DB --remote
bunx wrangler d1 execute DB --remote --command "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('achievement_unlocks', 'achievement_route_clears')"
```

Both table names must come back before the deploy. If the Worker is already live against an unmigrated database, apply and verify the migration, then redeploy; until then its server log names the missing schema while clients see only empty identity unlocks or a generic achievement-route 500. Do not drop the new tables when rolling back any deploy: they are additive, the previous Worker ignores them, and dropping them later would discard earned progress. Preview has no `DB` binding; give an isolated Preview database both migrations before binding it.

How the bucket is laid out (`scripts/upload_r2.sh`, run by CI's `publish` job on every push to main):

- `assets/<file>` for each file `src/game/generated/assets-version.json` lists (the packs, the stage music and the DOM's art), with `Cache-Control: no-cache`, so browsers revalidate by ETag and take a changed file on their next load. Only files whose bytes changed are uploaded (each is one PUT, so its ETag is its MD5), and every key the mirror does not hold is deleted, so nothing needs pruning by hand. The script refuses an unfinished or modified export (rerun `bun run assets`).
- `generated.tar.gz`, `src/game/generated/` stamped with its commit (`.commit`). A production Workers build waits up to 15 minutes for its own commit's (`FETCH_WAIT_SECONDS`, set in `build.sh`), since it starts on the push, alongside CI; if a later push replaced it first, that push's build deploys instead. Preview builds take main's latest, so a Worker Preview runs the branch's code on main's data and art. A pull request adding a new fighter previews on main's data without that fighter until it merges.
- Main's deploy and its publish are not atomic: for the minute between them, the live game runs the old build on the new art.
- Cloudflare's default cache skips `.wav`: add a Cache Rule on the bucket's custom domain matching `http.host` to the bucket's host and `http.request.uri.path.extension` to `wav`, with Cache eligibility set to Eligible for cache.
- Pack audio is WebAudio only; the loader skips sounds when there is no `AudioContext`.

Builds of other branches (Worker Previews) do not inherit production settings: in the Worker's **Settings** → **Build**, add the same `VITE_ASSET_BASE` to the Previews build variables and set the Preview command to `npx wrangler preview` (`wrangler.jsonc` carries the Preview configuration it needs).

## Sign-in and profile

`profile.html` mounts `src/profile/` (the Menu's Profile ↗ link opens it in a new tab); the Worker entry `src/worker/` (`main` in `wrangler.jsonc`) answers only `/api/*` and every other unmatched path gets a plain 404 — `POST /api/auth/google` verifies a Google Identity Services credential against Google's published JWKS with `jose` (RS256 only, the configured client ID as audience, either `accounts.google.com` issuer form, `sub` and `exp` required), upserts the `users` row keyed by the Google `sub`, and sets `scwu_session`, an HS256 `jose` JWT cookie with `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` on HTTPS and a seven-day expiry; `POST /api/auth/signout` clears it; `GET /api/me` reads it and includes the account's achievement unlocks. `GET /api/achievements` lists the account's unlocks and route clears; `POST /api/achievements` takes a bounded `{events}` fact batch from the game and returns only the unlocks that request inserted. `migrations/0001_users.sql` and `migrations/0002_achievements.sql` are the migrations.

The Profile page's **Achievements** tab (`profile.html#achievements`, or `#profile`) is hash-only and needs no other route; it shows progress, the latest three unlocks and all twelve badges with earned dates, while the signed-out form shows locked previews with its sign-in prompt. The signed-in Menu row shows N / 12, and each new unlock shows a non-blocking arena toast. The profile's cheat banner reflects the saved `scwu.cheats` switch; cheated runs earn nothing. Badges are served from this site's `/achievements/` (the Vite public base), not the R2 art export.

`wrangler.jsonc` contains the public Google client ID and D1 binding, but sign-in also needs the build variables, Worker secrets and database migrations below. Missing configuration makes `/api/*` fail loudly — `500 {"error":"missing DB"}`, `"missing GOOGLE_CLIENT_ID"`, `"missing SESSION_SECRET"` or `"invalid SESSION_SECRET"` (under 32 UTF-8 bytes). Without `VITE_GOOGLE_CLIENT_ID`, the profile page renders "Sign-in unavailable" plus local locked badge previews and makes no requests, and the Menu hides the Profile row and never calls `/api`. The game itself needs none of this.

Owner setup:

1. **Google OAuth Web client.** In Google Cloud Console, create an OAuth **Web** client and register exact JavaScript origins — no wildcards:
   - the production origin, `https://scwu.hapadona.com` (the `scwu-web` Worker's public site is `https://scwu.hapadona.com/`),
   - each branch's stable Preview alias (Previews are public unless access controls are configured),
   - `http://127.0.0.1:5173` for local `bun run dev` (use the port Vite actually prints).

   Never register a per-deployment Preview URL such as `https://a415e97d-scwu-web.cwchanap.workers.dev` — it changes on every push, so GIS sign-in would break on the next deploy. Google's origin changes can take minutes or hours to propagate.

2. **Separate D1 databases.** Production binds `DB` to `scwu-web`. Preview currently has no `DB` binding, so its API returns `missing DB` until an isolated `scwu-web-preview` database is created, migrated, and bound under `previews.d1_databases`. Never bind Preview to production data.

3. **One public client ID, two delivery paths.** `vars.GOOGLE_CLIENT_ID` (production) and `previews.vars.GOOGLE_CLIENT_ID` (Preview) are committed plaintext runtime vars — the audience the Worker verifies each Google token against; keep the two equal. `wrangler deploy` overwrites dashboard-set plaintext vars (this project does not use `keep_vars`), so setting them only in the dashboard loses them on the next deploy. `VITE_GOOGLE_CLIENT_ID` is a separate **build** variable — set it to the same public ID in the Worker's production and Previews build variables, and pass it to `bun run dev` locally — which Vite inlines into the bundle so the Menu's Profile row and the profile page's GIS button appear only when configured. It is a public identifier, not a secret: never store it with `wrangler secret put`.

4. **`SESSION_SECRET` per environment.** A Worker secret of at least 32 UTF-8 bytes (`openssl rand -base64 48` is fine), set separately for production (`bunx wrangler secret put SESSION_SECRET`, or the dashboard's Worker secrets) and for Previews (the Worker's Preview secrets, or a Previews Base secret for new branches). Base-secret changes do not update existing Previews; set the secret on an existing Preview separately. Each environment needs an independently generated value — a Preview deployment can read its own secret, so reusing production's would let it forge production sessions; only the name is shared. Never commit it. Locally it goes in the gitignored `.dev.vars` file (`SESSION_SECRET=...`); Vite's `server.fs.deny` already refuses to serve `.dev.vars*` and `.env*`.

5. **Apply the migrations before deploying (`0001_users.sql`, `0002_achievements.sql`).** The deploy never runs them, and before `0002` is applied sign-in and `/api/me` stay up with empty unlocks while the achievement routes answer a generic 500 (Release gate, above). Use `bunx wrangler d1 migrations apply DB --local` for local development and `bunx wrangler d1 migrations apply DB --remote` once for the production database. The achievements migration adds `achievement_unlocks` and `achievement_route_clears`; it depends on `0001`'s `users` table. Create a separate migration configuration targeting the Preview database by its real ID and apply both migrations to it separately. The remote command changes production data: confirm the target and check any existing `users` table's schema before applying it. The migrations create tables if absent; they do not modify an existing table to match.

Local development is two processes, since `vite.config.ts` proxies `/api` to `127.0.0.1:8787`: start `bunx wrangler dev --port 8787` in one terminal (it needs `dist/` to exist — run `bun run build` once or `mkdir -p dist` — and reads `.dev.vars` and the committed `vars`), and in another `VITE_GOOGLE_CLIENT_ID=<public-id> bun run dev`. Omit the variable for the unconfigured mode, which needs no second process at all. The proxy preserves the browser's `Host`, so the Worker's same-origin check on the mutation routes still passes, and `wrangler dev` binds `DB` to its local SQLite once the `--local` migration has run. Wrangler's vars do not reach the separate Vite process — supply the public build-time ID there explicitly.

A Cloudflare Preview build runs on main's published data and art (Deploy to Cloudflare), and is not one of the Actions jobs. Verify real Google sign-in, the Menu identity row and `/api/me` against a Preview after setup is complete.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs on pushes to `main`, on pull requests and by hand. Its `assets` job runs first; then **build-and-lint** and **test** (unit), on `main` and manual runs only **playwright** (`e2e/`, against the dedicated configured and unconfigured `dist-e2e-*` bundles the web server builds — not the `dist/` build), and on main **publish**. All of them are skipped while a pull request is a draft, so local runs are the only verification until it is marked ready. Dependabot opens weekly grouped PRs for Bun and Actions.

The `assets` job pulls the hand-off and the game art from DVC (`scripts/pull_assets.sh`, with the pinned tools from `requirements-dvc.txt` and the `GDRIVE_CREDENTIALS_DATA` secret), runs the export, and passes it on as two artifacts kept for a day: `generated` (`src/game/generated/`, the fixtures and the game art under `art/*/game/`) for every job, and `published` (the files the game loads) for playwright and publish. The hand-off never leaves that job. Playwright serves the exported art from the e2e builds' own `/assets/`, so a manual run on a branch tests its new art before it is published. Pull requests don't run Playwright. On a push to main, **publish** mirrors the export into R2 (`scripts/upload_r2.sh`, one run at a time); pull requests publish nothing and touch no bucket. Fork pull requests get no secrets and cannot pull the hand-off. When `assets` fails, the jobs after it are skipped, and GitHub counts a skipped required check as passing, so require `assets` too if branch protection requires checks. Locally, `bun run build && bun run e2e` runs the browser test.

The `test` job requires a nonempty LCOV report at `coverage/lcov.info` and uploads it to Codecov using GitHub Actions OIDC on main pushes and eligible same-repository pull requests. Fork and Dependabot pull requests still generate the report but skip the upload. Upload errors do not fail CI. With a full local export and handoff, use `bun run test:coverage` locally.

## Play

| Action        | 1P keyboard | 2P keyboard | Standard pad                   |
| ------------- | ----------- | ----------- | ------------------------------ |
| Move          | A / D       | ← / →       | D-pad left/right or left stick |
| Jump / crouch | W / S       | ↑ / ↓       | D-pad up/down or left stick    |
| Punch / kick  | G / H       | , / .       | X / A                          |
| Throw         | J           | /           | B                              |
| Hit Up        | K           | ;           | Y                              |
| IORI          | F           | L           | RB                             |
| EX            | E           | '           | LB                             |
| Dash          | left Shift  | right Shift | RT                             |
| Menu          | —           | —           | Start                          |
| Back / pause  | —           | —           | View                           |

On character select, EX also flips a cell marked ⇄ between its two fighters (Z-MEGA and SHIN-Z) while the cursor rests on it, in VS single and story mode; the attack key then picks the one shown. The touch pad offers it as a Form button.

The table shows the defaults. Both players' keyboard keys and standard-pad attack buttons (A/B/X/Y/LB/RB/LT/RT) can be rebound in the in-game **Menu → Controls** tab — pick 1P or 2P (Tab in that tab; on a pad, ↑/↓ focuses the player row, then → focuses 2P and A selects it), choose Pad 1, Pad 2 or None for the controller, then activate a cell and press the new key or pad button. Changes apply immediately and are saved on this device only; Reset restores that player's defaults. A key belongs to one action across both players and a pad button to one attack on its pad: binding a taken key moves it and leaves the old action unbound (the note names it), and taking the other player's pad sets that player to None. While listening, Backspace or Delete clears a keyboard binding and Esc (or a pad's View — from any pad while listening for a key, from the assigned pad while listening for a button) cancels; system keys (Esc, Enter, Tab, P, R, Backquote, Ctrl+`, Backspace/Delete and the bare Ctrl/Alt/Meta modifiers) can't be bound. The D-pad and left stick always move, and Start/View stay fixed. The touch buttons and the **Move list** guide keep showing the defaults above; the arena's screen-reader description follows your bindings instead.

The fixed keyboard commands stay as before: Enter confirms on the mode select (or click or tap a sign board), P pauses and resumes, Escape steps back on the mode select or goes to the title on character select and otherwise pauses, R resets or returns to the title from the mode select and demos, and Ctrl + Backquote opens the summon dialog over a running match with Cheat mode on. In the **Menu**, Q/E cycle the Match, Cheats and Controls tabs, arrows move and adjust, Enter activates, and Esc closes; a pad does the same there (LB/RB switch tabs, A selects, B backs out).

Only standard-mapped pads are read: the D-pad or the left stick moves, and the stick presses at half deflection and releases below 35%. By default Pad 1 (native slot 0) is player 1 and Pad 2 (slot 1) player 2, but Menu → Controls can reassign each player Pad 1, Pad 2 or None; slots are never compacted or promoted, and a missing or non-standard pad stays neutral. Outside VS, both players' keyboards and assigned pads merge for solo play, so a lone pad in either slot plays solo there through the player it is assigned to. In VS single a fresh attack from the second player's keys or 2P's assigned pad joins the select instead, even when Pad 1 is absent: the joining press chooses nothing, and each side then moves and picks on its own (X, A, B and Y are the same four palettes as G, H, J and K). TEAM VS and story never join. A joined VS starts the Vs. CPU mode's real rounds — intro, timer and HUD — but its second seat is the other human, never the CPU, and it earns no achievements.

Specials and supers are motion commands (↓→ G, →↓↘ G, ↓→↓→ H, …), read toward the opponent. The **Move list** link in the in-game **Menu** opens [instructions.html](instructions.html): one page per fighter with every move in table form. It always shows the default keys; your own bindings live in **Menu → Controls**.

The title opens SINGLE (story), VS and TEAM VS; the **Menu** button at the arena's top right (or a pad's Start) pauses the fight and chooses the fighter, opponent, stage, music and mode (free practice with a practice partner, Vs. CPU, or story), the practice toggles, the live Enemy HP bars option, the keyboard and pad bindings, and the cheat settings — HP, EN, damage, low-HP and B.R. rules — that apply from the next match or battle. With Cheat mode on, **Ctrl + Backquote** summons a CPU enemy or partner into the running match. Leaving the window pauses the match. Touch buttons cover every 1P control; a standard-mapped pad covers either player's; landscape is recommended on phones. Browser audio starts only after a real key press, click or tap, so a pad button alone may not unlock sound. The text outside the canvas reads English, 日本語 or 繁體中文: a first visit follows the browser's language, and the Menu's Language row (or the EN / 日本語 / 繁中 picker on the guide and profile pages) changes it for all three pages, saved on this device.

To play the new bosses, pick **SAIBA** on cell 33 or highlight **3-TIMES** and press **EX** (default **E**) to switch to **5-TIMES**. In SINGLE, both can start STORY or B.R. MODE. They also appear as CPU bosses.

[docs/gameplay.md](docs/gameplay.md) describes how each mode, move, chain, cancel, reaction and round rule plays.

## Evidence

Behavior recovered from the source (each fighter's moves, objects, reactions, commands, boxes, damage, the camera, HUD, KO and CPU) is kept apart from rules authored for training (the split keyboard and standard-pad bindings, the Shift dash, practice partners and settings, and the local-VS join). Vitest pins each rule's ticks and positions and compares the idle interpreter with independent Python traces; the original Windows game has not been run here. Scope: all 45 fighters (and the authored SHUWA, TOPPA, DELTA, 5-TIMES and SAIBA) and 18 original stages and eight authored B.R. stages, local single-player and local two-player VS on keyboard or standard-mapped gamepad (touch drives only player 1, so player 2 needs the 2P keys or 2P's assigned pad — Pad 2 by default); no online multiplayer, non-standard or raw joystick mapping, or full gameplay VM. [docs/evidence.md](docs/evidence.md) cites the action indices, PCs, opcodes and engine addresses behind each rule.

## Files and assets

[AGENTS.md](AGENTS.md) maps the source tree: `src/game/` (rules, rendering, select screens, CPU), `src/instructions/` (the controls guide), `scripts/export_assets.py` (asset export) and `docs/`.

The original handoff stays unchanged and Vite refuses to serve it. The exporter writes selected PNGs, WAVs and the eight MP3 stage themes to `public/assets/`, with the authored art under `art/` (the EN digits 700–1000, DoraEmon's name plate, SHUWA's, TOPPA's, DELTA's and SAIBA's drawings, effects and select and HUD art, and 5-TIMES's colours and select and HUD art), none of it cut from the game; generated assets and fixtures are gitignored and regenerated locally. The deployed game serves them from the public R2 bucket, which is the owner's choice and does not establish redistribution rights.
