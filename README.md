# KaviKanvas

KaviKanvas turns a photo and a poem into an Instagram-ready 4:5 image. It supports English, Hindi, Urdu, and Gujarati, plus JPG, PNG, WebP, and HEIC/HEIF photos. Photo decoding, analysis, and rendering happen on-device.

## Run locally

```sh
python3 -m http.server 8080
```

Then open <http://localhost:8080>.

## Deploy with GitHub Pages

The workflow in `.github/workflows/pages.yml` deploys the app whenever code is pushed to `main`. Enable **Settings → Pages → Build and deployment → GitHub Actions** if GitHub Pages is not enabled automatically. The live URL appears under **Settings → Pages** and in the workflow deployment.

To publish a change, commit it on `main` and push:

```sh
git add <changed-files>
git commit -m "Describe the change"
git push origin main
```

GitHub Actions then publishes the new version. Check the **Actions** tab for a successful **Deploy to GitHub Pages** run before testing the live site.

## Privacy

Photos, poems, and rendering stay on the device. KaviKanvas makes no AI or Cloudflare requests. Browsers without native HEIC/HEIF support use the bundled `heic2any` decoder locally; its MIT license is in `vendor/heic2any-LICENSE.md`. The 1.35 MB decoder loads from this app only when needed and is cached by the service worker. To use HEIC/HEIF while offline, open one such photo while online first.
