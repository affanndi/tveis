#!/usr/bin/env bash
# Mengunduh pustaka JS ke web/vendor supaya alat PDF/MP3/QR jalan offline di APK.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p web/vendor
CDN=https://cdnjs.cloudflare.com/ajax/libs
get() { curl -fsSL --retry 3 "$1" -o "web/vendor/$2"; echo "  ✓ $2"; }
get $CDN/pdf.js/3.11.174/pdf.min.js pdf.min.js
get $CDN/pdf.js/3.11.174/pdf.worker.min.js pdf.worker.min.js
get $CDN/jspdf/2.5.1/jspdf.umd.min.js jspdf.umd.min.js
get $CDN/pdf-lib/1.17.1/pdf-lib.min.js pdf-lib.min.js
get $CDN/lamejs/1.2.1/lame.min.js lame.min.js
get $CDN/qrcodejs/1.0.0/qrcode.min.js qrcode.min.js
get https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js jsQR.js
cp config.json web/config.json
