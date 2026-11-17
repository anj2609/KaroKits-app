#!/usr/bin/env bash
# Store builds of the Game Hub (see RELEASE.md). Refuses to build without AdForge's real https address, and
# Android without the release key in android/key.properties.
#
#   ADFORGE_URL=https://ads.example.com tool/build_release.sh android   # app bundle for the Play Store
#   ADFORGE_URL=https://ads.example.com tool/build_release.sh ios       # archive for the App Store
set -euo pipefail
cd "$(dirname "$0")/.."

target="${1:-}"
if [[ "$target" != android && "$target" != ios ]]; then
  echo "usage: ADFORGE_URL=https://... tool/build_release.sh android|ios" >&2; exit 2
fi
if [[ "${ADFORGE_URL:-}" != https://* ]]; then
  echo "refusing: set ADFORGE_URL to AdForge's https:// address on the internet (players' phones must reach it)" >&2; exit 2
fi
url="${ADFORGE_URL%/}"

if [[ "$target" == android ]]; then
  if ! grep -qs '^storeFile=' android/key.properties; then
    echo "refusing: android/key.properties with the release key is missing (RELEASE.md, step 1)" >&2; exit 2
  fi
  flutter build appbundle --release --dart-define=ADFORGE_URL="$url"
  echo "Upload build/app/outputs/bundle/release/app-release.aab in the Play Console."
else
  flutter build ipa --release --dart-define=ADFORGE_URL="$url"
  echo "Upload the archive in build/ios/archive with Xcode's Organizer or Transporter."
fi
