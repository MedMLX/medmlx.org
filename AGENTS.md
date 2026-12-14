# medmlx.org

Static MedMLX website (HTML, CSS and JavaScript) served by Cloudflare as static assets
(Worker `medmlx`, `wrangler.jsonc`) on `medmlx.org` and `www.medmlx.org` only. Cloudflare
does not build the site, and there is no `workers.dev` or preview address.
`worker.mjs` serves byte ranges for the SIAM rotation. Test seeking with
Wrangler against `dist/pages/`. The Python source preview loads whole clips.

## Rules

- List only public runtimes; copy requirements and commands from each package's tagged docs.
- `site/releases.js` owns reviewed package versions and shared install commands (`packageUrl()`
  for PyPI). On a new release, review the `v<version>` tag, update the catalog and examples,
  and run `make release-check`. Never use unreleased `main` instructions for published packages.
- `site/render.js` renders every page without a DOM; `site/app.js` adds browser behavior only.
  Command builders emit shell text only; fonts and brand assets keep their own terms.
- Record each site image's source and render command in `site/assets/hero/README.md`.

## Checks and deploy

- `make serve` previews locally; `make test` runs hermetic tests; `make qa` adds lint, type
  checks, local asset checks and `make release-check`.
- `make release-check` (needs network; passes `gh` auth as `GITHUB_TOKEN` to GitHub hosts
  only) checks PyPI, tagged READMEs (plus `docs/usage.md` for older tags), CLI options, pinned
  HF weight revisions and sizes, peak memory figures, and wheel-only `uv pip compile` resolution
  on macOS/arm64 Python 3.13 without installing or running models. `.github/workflows/release-check.yml`
  runs it daily against `main`.
- `make pages` runs the release check before replacing `dist/pages/`, prerendering routes (with
  trailing `/`), `sitemap.xml`, `robots.txt`, `llms.txt`, `llms-full.txt`, `catalog.json` and
  per-model `index.html.md`. Network failures leave the previous export intact.
- `make film-check` (needs `npm ci`) tests the homepage in headless Chrome.
  `make iphone-film-check` and `make iphone-model-check` test on a USB-paired iPhone with Safari
  Web Inspector and Remote Automation enabled (set `FILM_URL` for previews).
- `make deploy` runs `film-check` on `dist/pages/` and uploads straight to `medmlx.org` via
  pinned Wrangler (`npx wrangler login` once; set `CLOUDFLARE_ACCOUNT_ID`). Preview first with
  `make serve` or `npx wrangler dev`.
