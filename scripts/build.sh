#!/bin/bash
# `bun run build`. Cloudflare's git build (Workers Builds sets WORKERS_CI)
# cannot export the game's data: scwu-web-handoff/ is not in git. There it
# fetches the generated data upload_r2.sh left in the R2 bucket for this
# commit's exporter fingerprint instead (fetch-generated.sh). VITE_ASSET_BASE,
# the bucket's public URL, is a build variable set in the Cloudflare dashboard.
# Anywhere else it exports, type-checks and builds.
set -euo pipefail

node "$(dirname "$0")/check-google-client-id.mjs"

if [ -n "${WORKERS_CI:-}" ]; then
  bash "$(dirname "$0")/fetch-generated.sh" generated
else
  bun run assets
  bun run check
fi

bunx vite build
