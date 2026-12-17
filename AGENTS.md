# medmlx.org

Static MedMLX website (HTML, CSS and JavaScript) served by Cloudflare as static assets
(Worker `medmlx`, `wrangler.jsonc`) on `medmlx.org` and `www.medmlx.org` only. Cloudflare
does not build the site, and there is no `workers.dev` or preview address.

## Commands

```sh
make serve             # preview locally
make test              # hermetic tests
make qa                # test plus lint, type checks, local asset checks and release-check
make release-check     # needs network
make pages             # release-check, then export to dist/pages/
make film-check        # homepage in headless Chrome (needs npm ci)
make iphone-film-check # USB-paired iPhone with Safari Web Inspector and Remote Automation
make iphone-model-check
make deploy            # film-check on dist/pages/, then upload to medmlx.org
```

- `make release-check` passes `gh` auth as `GITHUB_TOKEN` to GitHub hosts only. It checks
  PyPI, tagged READMEs (plus `docs/usage.md` for older tags), CLI options, pinned HF weight
  revisions and sizes, peak memory figures, and wheel-only `uv pip compile` resolution on
  macOS/arm64 Python 3.13, without installing or running models.
  `.github/workflows/release-check.yml` runs it daily against `main`.
- `make pages` prerenders routes (with trailing `/`), `sitemap.xml`, `robots.txt`, `llms.txt`,
  `llms-full.txt`, `catalog.json` and per-model `index.html.md`. A network failure leaves the
  previous export intact.
- The iPhone checks take `FILM_URL` for previews.
- `make deploy` uses pinned Wrangler: run `npx wrangler login` once and set
  `CLOUDFLARE_ACCOUNT_ID`. Preview first with `make serve` or `npx wrangler dev`.

## Rules

- List only public runtimes. Copy requirements and commands from each package's tagged docs.
- `site/releases.js` owns reviewed package versions and shared install commands (`packageUrl()`
  for PyPI). On a new release, review the `v<version>` tag, update the catalog and examples,
  and run `make release-check`. Never use unreleased `main` instructions for published packages.
- `site/render.js` renders every page without a DOM. `site/app.js` adds browser behavior only.
- Command builders emit shell text only. Fonts and brand assets keep their own terms.
- Record each site image's source and render command in `site/assets/hero/README.md`.
