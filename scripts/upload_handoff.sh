#!/bin/bash
# Upload scwu-web-handoff/research/ (the extracted containers and the Python
# parsers export_assets.py reads) as research.tar.gz to the private R2 bucket
# CI's assets job downloads it from (ensure-bundle.sh), so CI can export a
# bundle that is missing. Run once, and again whenever the handoff changes.
# The bundle fingerprint does not cover the handoff, so a change that alters
# the export also needs a commit touching export_assets.py (README, step 4).
# Needs the AWS CLI and upload_r2.sh's R2_ACCOUNT_ID, AWS_ACCESS_KEY_ID and
# AWS_SECRET_ACCESS_KEY, exported or in .env. The bucket (scwu-web-handoff, or R2_HANDOFF_BUCKET)
# must already exist, and must stay private: the repo and the workflow are
# public, and the handoff is the original game's files.
set -euo pipefail
if [ -z "${R2_ACCOUNT_ID:-}" ] && [ -f .env ]; then set -a; . ./.env; set +a; fi
: "${R2_ACCOUNT_ID:?set R2_ACCOUNT_ID}"
if [ ! -d scwu-web-handoff/research ]; then
  echo "no scwu-web-handoff/research beside package.json" >&2
  exit 1
fi

export AWS_DEFAULT_REGION=auto
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required
export AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
bucket="${R2_HANDOFF_BUCKET:-scwu-web-handoff}"
COPYFILE_DISABLE=1 tar --no-xattrs --exclude=__pycache__ -czf - -C scwu-web-handoff research |
  aws s3 cp - "s3://$bucket/research.tar.gz" \
    --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" --only-show-errors
echo "uploaded s3://$bucket/research.tar.gz"
