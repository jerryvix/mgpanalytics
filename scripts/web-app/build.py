"""Builds the web app (D-130): the iPhone app's own screens, exported for the web and served by the
website at mgp-analytics.com/app/. The output is committed under public/app/, so the website's
normal Vercel build serves it with nothing else to install.

  python3 scripts/web-app/build.py          # from the repo root, after `npm install` in mobile/

What it does:
1. Exports mobile/ for the web (`expo export --platform web`) with `experiments.baseUrl` set to
   /app only for the export. mobile/app.json is put back afterwards: the base path is part of the
   app config, so leaving it in would change the iPhone app's runtime fingerprint and stop
   over-the-air updates from reaching build 10.
2. Moves package assets out of assets/node_modules/ (git ignores that name) to assets/pkg/.
3. Makes it installable: a web manifest, the MGP icon at home-screen sizes, and the tags that let
   iPhone's Add to Home Screen open it full screen.
4. Replaces public/app/ with the result.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
MOBILE = os.path.join(ROOT, "mobile")
OUT = os.path.join(ROOT, "public", "app")
BASE = "/app"

HEAD = f"""
<meta name="description" content="Betting Splits, trends and Capper Picks for every game">
<meta name="theme-color" content="#000000">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="MGP">
<link rel="manifest" href="{BASE}/manifest.webmanifest">
<link rel="apple-touch-icon" href="{BASE}/icons/apple-touch-icon.png">
<link rel="icon" type="image/png" sizes="192x192" href="{BASE}/icons/icon-192.png">
"""

MANIFEST = {
    "name": "MGP Analytics",
    "short_name": "MGP",
    "description": "Betting Splits, trends and Capper Picks for every game",
    "start_url": f"{BASE}/",
    "scope": f"{BASE}/",
    "display": "standalone",
    "orientation": "portrait",
    "background_color": "#000000",
    "theme_color": "#000000",
    "icons": [
        {"src": f"{BASE}/icons/icon-192.png", "sizes": "192x192", "type": "image/png"},
        {"src": f"{BASE}/icons/icon-512.png", "sizes": "512x512", "type": "image/png"},
        {"src": f"{BASE}/icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
    ],
}


def export(dist: str) -> None:
    app_json = os.path.join(MOBILE, "app.json")
    original = open(app_json).read()
    cfg = json.loads(original)
    cfg["expo"].setdefault("experiments", {})["baseUrl"] = BASE
    try:
        open(app_json, "w").write(json.dumps(cfg, indent=2, ensure_ascii=False) + "\n")
        subprocess.run(["npx", "expo", "export", "--platform", "web", "--output-dir", dist, "--clear"],
                       cwd=MOBILE, check=True, env={**os.environ, "CI": "1"})
    finally:
        open(app_json, "w").write(original)


def installable(dist: str) -> None:
    index = os.path.join(dist, "index.html")
    html = open(index).read()
    # Full-bleed on iPhone (the app draws its own safe areas), and the app's name in the tab
    html = re.sub(r'<meta name="viewport"[^>]*>',
                  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">', html)
    html = re.sub(r"<title>.*?</title>", "<title>MGP Analytics</title>", html, flags=re.S)
    html = html.replace("</head>", HEAD + "</head>", 1)
    open(index, "w").write(html)
    json.dump(MANIFEST, open(os.path.join(dist, "manifest.webmanifest"), "w"), indent=2)
    icons = os.path.join(dist, "icons")
    os.makedirs(icons, exist_ok=True)
    src = Image.open(os.path.join(MOBILE, "assets", "images", "icon.png")).convert("RGB")
    for name, size in (("apple-touch-icon.png", 180), ("icon-192.png", 192), ("icon-512.png", 512)):
        src.resize((size, size), Image.LANCZOS).save(os.path.join(icons, name), optimize=True)


def no_node_modules(dist: str) -> None:
    """Expo puts package assets (the Geist fonts, expo-router's icons) under assets/node_modules/,
    which git ignores, so they'd never reach the website. Move them to assets/pkg/ and point
    the bundles there."""
    src = os.path.join(dist, "assets", "node_modules")
    if not os.path.isdir(src):
        return
    os.rename(src, os.path.join(dist, "assets", "pkg"))
    for d, _, files in os.walk(dist):
        for f in files:
            if f.endswith((".js", ".html", ".json", ".css")):
                path = os.path.join(d, f)
                text = open(path, encoding="utf-8").read()
                if "assets/node_modules/" in text:
                    open(path, "w", encoding="utf-8").write(text.replace("assets/node_modules/", "assets/pkg/"))


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        dist = os.path.join(tmp, "dist")
        export(dist)
        no_node_modules(dist)
        installable(dist)
        if os.path.exists(OUT):
            shutil.rmtree(OUT)
        shutil.copytree(dist, OUT)
    size = sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(OUT) for f in fs)
    print(f"web app written to public/app ({size // 1024} KB)")


if __name__ == "__main__":
    sys.exit(main())
