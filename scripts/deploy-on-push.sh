#!/bin/bash
# git pre-push hook: pushing master also deploys that exact commit to Cloudflare, using this machine's wrangler login.
# Install: ln -sf ../../scripts/deploy-on-push.sh .git/hooks/pre-push   Skip once: git push --no-verify
set -uo pipefail
ROOT=$(git rev-parse --show-toplevel)
SHA=
while read -r _ local_sha remote_ref _; do
  [ "$remote_ref" = refs/heads/master ] && SHA=$local_sha
done
if [ -z "$SHA" ] || [[ "$SHA" =~ ^0+$ ]]; then exit 0; fi

# Build a clean copy of the commit so uncommitted edits never reach the site.
TMP=$(mktemp -d) || exit 1
trap 'rm -rf "$TMP"' EXIT
git -C "$ROOT" archive "$SHA" | tar -x -C "$TMP" || exit 1
ln -s "$ROOT/node_modules" "$TMP/node_modules"
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE
export WRANGLER_HIDE_BANNER=true
echo "Deploying ${SHA:0:7} to Cloudflare…"
if (cd "$TMP" && npm run deploy) >"$TMP/deploy.log" 2>&1 </dev/null; then
  echo "Deployed ${SHA:0:7} to https://suno-down.com"
else
  tail -25 "$TMP/deploy.log" >&2
  echo "Deploy failed, so the push was stopped. If the login expired: npx wrangler login. To push without deploying: git push --no-verify" >&2
  exit 1
fi
