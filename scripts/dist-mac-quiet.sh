#!/bin/sh
# Builds the macOS .dmg with a neutral process name: Activity Monitor shows «Audio Monitor» and «Audio Monitor Helper …»,
# while Finder, Launchpad, Spotlight and the Dock still show Copilot. Only the build changes; the app reads its name,
# data folder and Keychain entry from package.json, so settings, keys and history are shared with the regular build.
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./package.json').version")
NAME="Audio Monitor"
rm -rf release/mac-arm64
npx electron-vite build
npx electron-builder --mac dir --arm64 --publish never -c.productName="$NAME"
APP="release/mac-arm64/$NAME.app"
# Activity Monitor shows CFBundleName, Finder shows the folder name; a CFBundleDisplayName would override both.
/usr/libexec/PlistBuddy -c "Delete :CFBundleDisplayName" "$APP/Contents/Info.plist" 2>/dev/null || true
# The plist edit breaks the seal, so the bundle is signed again the way electron-builder signs it: ad-hoc, hardened runtime.
codesign --force --deep --options runtime --entitlements resources/entitlements.mac.plist --sign - "$APP"
codesign --verify --deep --strict "$APP"
rm -rf release/mac-arm64/Copilot.app
mv "$APP" release/mac-arm64/Copilot.app
# electron-builder would name the app in the .dmg after productName again, so the image is made here.
STAGE=$(mktemp -d)
chmod 755 "$STAGE"
ditto release/mac-arm64/Copilot.app "$STAGE/Copilot.app"
ln -s /Applications "$STAGE/Applications"
OUT="release/Copilot-$VERSION-arm64-quiet.dmg"
rm -f "$OUT"
hdiutil create -quiet -volname "Copilot $VERSION" -srcfolder "$STAGE" -format UDZO -ov "$OUT"
rm -rf "$STAGE"
echo "$OUT"
