# App icon source

Drop the source image(s) here, then run (from the project root):

    npx capacitor-assets generate --android --assetPath appicon

That regenerates every density in `android/app/src/main/res/mipmap-*/`.

## What to provide

Simplest - one square image, used for everything:

| File | Size | Notes |
|---|---|---|
| `icon.png` | 1024 x 1024 | No transparency. No rounded corners - Android applies its own mask |

Better, if you want a proper adaptive icon (Android 8+), supply the two
layers separately instead:

| File | Size | Notes |
|---|---|---|
| `icon-foreground.png` | 1024 x 1024 | The artwork, transparent background |
| `icon-background.png` | 1024 x 1024 | Flat colour or simple texture behind it |

**Keep the important artwork inside the middle ~66%.** Android crops
adaptive icons to a circle, squircle, or rounded square depending on the
launcher, and anything near the edges gets cut off.
