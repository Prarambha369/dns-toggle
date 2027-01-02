#!/bin/sh
# Build the installable extension zip in dist/.
# Plain zip, not `gnome-extensions pack`: GNOME 45+ compiles extension schemas
# itself, so the zip ships only the XML and no gschemas.compiled.
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
UUID=dns-toggle@misterbashyal
OUT="$ROOT/dist"
ZIP="$OUT/$UUID.shell-extension.zip"

mkdir -p "$OUT"
rm -f "$ZIP"

glib-compile-schemas --strict --dry-run "$ROOT/schemas"
(CDPATH= cd -- "$ROOT" && zip -qr "$ZIP" \
    metadata.json extension.js prefs.js LICENSE lib icons \
    schemas/org.gnome.shell.extensions.dns-toggle.gschema.xml)

echo "$ZIP"
unzip -l "$ZIP"
