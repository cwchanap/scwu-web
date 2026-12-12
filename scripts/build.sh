#!/bin/bash
# `bun run build`. Cloudflare's git build (Workers Builds sets WORKERS_CI)
# cannot export the game's data: the hand-off is in DVC, not git. There it
# fetches the generated data CI's publish job left in the R2 bucket from main
# instead (fetch-generated.sh): a production build waits up to 15 minutes for
# its own commit's, since the build starts on the push, alongside CI. Preview
# builds take main's latest. VITE_ASSET_BASE, the bucket's public URL, is a
# build variable set in the Cloudflare dashboard. Anywhere else it exports,
# type-checks and builds.
set -euo pipefail

node "$(dirname "$0")/check-google-client-id.mjs"

if [ -n "${WORKERS_CI:-}" ]; then
  FETCH_WAIT_SECONDS="${FETCH_WAIT_SECONDS:-900}" bash "$(dirname "$0")/fetch-generated.sh"
else
  bun run assets
  bun run check
fi

bunx vite build
