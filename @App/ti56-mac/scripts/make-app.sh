#!/bin/bash
# Setzt build/TI-56.app zusammen: Universal-Binary, Symbol, Bundle, Ad-hoc-Signatur.
# Aufruf: make-app.sh <projektordner ti56-mac>
set -euo pipefail

P="${1:?Aufruf: make-app.sh <ordner ti56-mac>}"
NMT="$(cd "$P/../.." && pwd)"
RES="$P/Resources"
OUT="$P/build"
APP="$OUT/TI-56.app"

version="$(tr -d '[:space:]' < "$P/VERSION")"
commit="$(git -C "$NMT" rev-parse --short HEAD 2>/dev/null || echo nogit)"
if [ "$commit" != nogit ] && [ -n "$(git -C "$NMT" status --porcelain -- "@App" 2>/dev/null)" ]; then
  commit="$commit-dirty"
fi

# 1. Rechenwerk prüfen, wenn Node da ist
if command -v node >/dev/null 2>&1; then
  node "$P/test/engine.test.js"
else
  echo "make-app: node fehlt, Test des Rechenwerks übersprungen"
fi

# 2. Universal-Binary
swift build --package-path "$P" -c release --arch arm64 --arch x86_64
BIN="$(swift build --package-path "$P" -c release --arch arm64 --arch x86_64 --show-bin-path)/TI56"

# 3. Symbol
rm -rf "$OUT/icon" && mkdir -p "$OUT/icon"
swift "$P/scripts/make-icon.swift" "$OUT/icon/TI56.iconset"
iconutil -c icns "$OUT/icon/TI56.iconset" -o "$OUT/icon/TI56.icns"

# 4. Bundle
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$BIN" "$APP/Contents/MacOS/TI56"
cp "$RES/ti56.html" "$RES/engine.js" "$APP/Contents/Resources/"
cp "$OUT/icon/TI56.icns" "$APP/Contents/Resources/TI56.icns"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key><string>de</string>
  <key>CFBundleExecutable</key><string>TI56</string>
  <key>CFBundleIconFile</key><string>TI56</string>
  <key>CFBundleIdentifier</key><string>at.aibex.ti56</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>CFBundleName</key><string>TI-56</string>
  <key>CFBundleDisplayName</key><string>TI-56</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$version</string>
  <key>CFBundleVersion</key><string>$version+$commit</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.utilities</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSHumanReadableCopyright</key><string>Copyright 2026 AIbex KG. Nachbildung nach dem Vorbild des TI SR-56; nicht mit Texas Instruments verbunden.</string>
</dict>
</plist>
PLIST

# 5. Signatur (ad hoc, App Sandbox; network.client braucht WebKit auch für lokale Seiten)
codesign --force --options runtime --entitlements "$P/scripts/TI56.entitlements" --sign - "$APP"
codesign --verify --strict "$APP"

echo "build: $APP ($version+$commit)"
lipo -archs "$APP/Contents/MacOS/TI56"
