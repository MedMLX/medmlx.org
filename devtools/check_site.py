"""Check that site-root references resolve across every rendered route and asset file.

Prerenders all routes exported by ``site/render.js`` via ``devtools/prerender.mjs``,
then checks every local ``src``, ``href``, ``data-src``, ``poster``, ``srcset``,
``url(...)``, and site-origin ``content`` reference in those pages plus
``styles.css``, ``app.js``, and ``assets/hero/credits.html``. Also checks that
``server.py`` parses.
"""

import ast
import json
import re
import subprocess
from pathlib import Path
from typing import cast

ROOT = Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
SITE_ORIGIN = "https://medmlx.org"
# Written by devtools/export-site.mjs, not stored under site/.
GENERATED = {"/llms.txt", "/llms-full.txt", "/catalog.json", "/sitemap.xml", "/robots.txt"}
ATTR_PATTERN = re.compile(
    r'(?:src|href|data-src|poster|srcset)="([^"]*)"|url\([\'"]?([^\'")]+)|content="([^"]*)"'
)


def render_site_pages() -> tuple[set[str], dict[str, str]]:
    """Return all declared routes and prerendered HTML keyed by route."""
    script = """
import { readFileSync } from 'node:fs';
import { prerender } from './devtools/prerender.mjs';
import { routes } from './site/render.js';
const shell = readFileSync('./site/index.html', 'utf8');
const pages = Object.fromEntries([...routes, '/404'].map(route => [route, prerender(shell, route)]));
console.log(JSON.stringify({ routes, pages }));
"""
    result = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
        timeout=30,
    )
    if result.returncode:
        raise SystemExit(f"Cannot prerender site routes: {result.stderr.strip()}")
    payload = cast(dict[str, object], json.loads(result.stdout))
    route_paths = {
        str(route).rstrip("/") or "/" for route in cast(list[object], payload["routes"])
    }
    raw_pages = cast(dict[str, object], payload["pages"])
    return route_paths, {str(k): str(v) for k, v in raw_pages.items()}


def check_text(name: str, body: str, routes: set[str], missing: list[str]) -> None:
    """Verify every local asset or route reference in ``body``."""
    for match in ATTR_PATTERN.finditer(body):
        raw = match.group(1) or match.group(2) or match.group(3) or ""
        # srcset may list comma-separated "<url> <width>" candidates.
        for candidate in raw.split(","):
            token = candidate.strip().split()[0] if candidate.strip() else ""
            if token.startswith(SITE_ORIGIN):
                token = token.removeprefix(SITE_ORIGIN) or "/"
            if not token.startswith("/") or token.startswith("//"):
                continue
            if "${" in token:
                if name.startswith("route:"):
                    missing.append(f"{name}: unexpanded template literal {token}")
                continue
            path = token.split("#")[0].split("?")[0].rstrip("/") or "/"
            if path in routes or path in GENERATED:
                continue
            if not (SITE / path.lstrip("/")).is_file():
                missing.append(f"{name}: {token}")


def main() -> int:
    ast.parse((ROOT / "server.py").read_text(), filename="server.py")
    routes, pages = render_site_pages()
    missing: list[str] = []
    for route, html in pages.items():
        check_text(f"route:{route}", html, routes, missing)
    for rel in ("index.html", "app.js", "styles.css", "assets/hero/credits.html"):
        check_text(rel, (SITE / rel).read_text(), routes, missing)
    if missing:
        raise SystemExit("Missing or invalid local references:\n  " + "\n  ".join(missing))
    print(f"Verified {len(pages)} rendered routes and site assets")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
