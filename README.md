# PoemPost

PoemPost turns a photo and a poem into an Instagram-ready 4:5 image. It supports English, Hindi, Urdu, and Gujarati, and works offline after its first load.

## Run locally

```sh
python3 -m http.server 8080
```

Then open <http://localhost:8080>.

## Deploy with GitHub Pages

The workflow in `.github/workflows/pages.yml` deploys the app whenever code is pushed to `main`. Enable **Settings → Pages → Build and deployment → GitHub Actions** if GitHub Pages is not enabled automatically. The live URL appears under **Settings → Pages** and in the workflow deployment.

## Privacy

Photos and poem rendering stay on the device. AI mood and caption suggestions are optional; when explicitly requested, the poem and optional signature are sent to the configured PoemPost Worker. Photos are never sent.
