# Fits — Owen's outfit app

A phone web app that styles outfits from your closet. No build step: it is plain HTML/CSS/JS.

## Try it on your PC
Open `index.html` in a browser. (Weather and offline mode need it served over http, e.g. GitHub Pages.)

## Put it on your iPhone with GitHub Pages
1. Create a GitHub repo (e.g. `fits`) and upload everything in this folder.
2. Repo Settings > Pages > Source: "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Open `https://<your-username>.github.io/fits/` in Safari on your iPhone.
4. Share > Add to Home Screen. It now opens full screen and works offline.

Note: on a free GitHub account, Pages sites come from public repos, so the clothing photos are viewable by anyone with the link.

## Files
- `items.js` — your clothes: name, type, fit (from the tags), color, vibe. Edit here to change the defaults.
- `stylist.js` — styling rules (fit balance, your palette, contrast, occasion, weather).
- `app.js`, `index.html`, `styles.css` — the interface.
- `img/` — background-removed, touched-up cutouts. Originals stay in the Clothes folder.
- `sw.js` — offline cache. Bump `VERSION` after you change files so phones pick up the update.

Your saved outfits, worn log, edits and new items are stored on the phone (Export backup in More).
