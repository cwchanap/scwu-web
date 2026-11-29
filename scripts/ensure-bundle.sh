#!/bin/bash
# CI's assets job: make sure the R2 bucket holds this checkout's bundle
# (bundles/<fingerprint>/, see fetch-generated.sh), and when it does not,
# export and upload it (`bun run assets`, then upload_r2.sh). Runners have no
# scwu-web-handoff/, so a miss first downloads research.tar.gz from the private
# handoff bucket that upload_handoff.sh fills, once per job, and links it in.
#
#   scripts/ensure-bundle.sh
#
# Needs VITE_ASSET_BASE, and on a miss upload_r2.sh's variables. Run from the
# root of the checkout to cover: it uses that checkout's fingerprint.sh,
# exporter and upload_r2.sh, so CI can run this copy against a pull request
# head that predates it.
set -euo pipefail
: "${VITE_ASSET_BASE:?set VITE_ASSET_BASE to the public URL of the R2 bucket}"
fingerprint=$(bash scripts/fingerprint.sh)

# generated.tar.gz goes up last, so it stands for the whole upload. The query
# string skips a 404 Cloudflare's cache may still hold for the plain URL.
if curl -fsIL -o /dev/null "${VITE_ASSET_BASE%/}/bundles/$fingerprint/generated.tar.gz?t=$(date +%s)$RANDOM"; then
  echo "bundles/$fingerprint/ is already in R2"
  exit 0
fi
echo "bundles/$fingerprint/ is not in R2 yet: exporting it"

: "${R2_ACCOUNT_ID:?set R2_ACCOUNT_ID}"
if [ ! -e scwu-web-handoff ]; then
  handoff="${RUNNER_TEMP:-/tmp}/scwu-web-handoff"
  if [ ! -d "$handoff/research" ]; then
    mkdir -p "$handoff"
    AWS_DEFAULT_REGION=auto AWS_RESPONSE_CHECKSUM_VALIDATION=when_required \
      aws s3 cp "s3://${R2_HANDOFF_BUCKET:-scwu-web-handoff}/research.tar.gz" - \
      --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" --only-show-errors |
      tar -xz -C "$handoff"
  fi
  ln -s "$handoff" scwu-web-handoff
fi

python3 scripts/export_assets.py
bash scripts/upload_r2.sh
