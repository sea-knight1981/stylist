# Personal Stylist (iPhone web app)

Daily outfit suggestions from your own wardrobe, with 2D and 3D mannequin previews.
Everything runs and is stored on your phone. Photos are analysed on the phone and never saved.

## Publish on GitHub Pages (about 5 minutes, free)

1. Sign in at github.com and create a new repository, for example `stylist`.
   Set it to **Public** (GitHub Pages on a free account needs a public repo; it holds only app code, none of your data).
2. In the repository, choose **Add file > Upload files** and drag in the *contents* of this folder
   (`index.html`, `manifest.webmanifest`, `sw.js`, `.nojekyll` and the `css`, `js`, `vendor`, `icons` folders). Commit.
3. Go to **Settings > Pages**. Under *Build and deployment* choose **Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
4. After a minute the site is live at `https://<your-username>.github.io/stylist/`.

## Install on the iPhone

1. Open the link in **Safari**.
2. Tap **Share > Add to Home Screen**. Open the app from the home-screen icon from then on.
3. Allow location when asked if you want automatic weather (used only to fetch today's "feels like" maximum from Open-Meteo). Without it, the app uses Dubai.

## Using it

- **Wardrobe > +**: photograph each item laid flat on a plain background, filling most of the frame. The app reads up to three colours and the pattern, then discards the photo. Pick the type, adjust anything, save.
- **Edit an item**: tap it to change details, re-photograph (replaces colours and pattern), mark as favourite, delete, or **Style around this**.
- **Today**: pick occasion, mood and weather. You get three varied outfits. Like, dislike, shuffle, or **Wear this** to log it (worn pieces rotate out for about a week).
- **Profile**: height, optional weight, build and mannequin tone shape both mannequins. Export a backup regularly to Files or iCloud Drive.

## Updating the app later

Replace the changed files in the repository. In `sw.js`, bump `VERSION` (for example `stylist-v2`) so phones pick up the new version. Your wardrobe data is not affected.

## Files

| File | Purpose |
|---|---|
| `js/vision.js` | Colour and pattern extraction from the photo |
| `js/replica.js` | Vector replica drawings for each garment type |
| `js/engine.js` | Styling rules: formality, colour harmony, mood, weather, rotation, feedback |
| `js/mannequin2d.js` / `js/mannequin3d.js` | Mannequin views |
| `js/catalog.js` | Garment types, occasions and moods (edit here to add your own) |
| `js/db.js` | On-phone storage and backup |
| `vendor/` | Three.js r170 (MIT licence) |
