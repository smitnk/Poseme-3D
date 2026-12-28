#!/bin/bash
set -eu
: "${STUDIO_KEY:?Provide Studio 4.0 keystore. No replacement key will be generated.}"
tool=${APKSIGNER:-apksigner}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
args=()
if [[ -n "${STUDIO_PASSWORD_FILE:-}" ]]; then args=(--ks-pass "file:$STUDIO_PASSWORD_FILE"); fi
"$tool" sign --ks-key-alias poseme-studio "${args[@]}" --ks "$STUDIO_KEY" --out "$tmp/build.apk" "$1"
"$tool" verify --print-certs "$tmp/build.apk" >"$tmp/signer"
grep -Fx 'Signer #1 certificate SHA-256 digest: d639352f83120250b0208d480764307381c2caaee6dc070d148b9854268a9811' "$tmp/signer" || { echo "Wrong certificate"; exit 1; }
mv "$tmp/build.apk" "$2"
