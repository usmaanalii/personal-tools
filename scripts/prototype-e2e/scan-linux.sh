#!/usr/bin/env bash
set -euo pipefail

revision=$(git rev-parse --verify --end-of-options "${1:-HEAD}^{commit}")
echo "Scanning Prototype in Linux Chromium at $revision"

endpoint=$(docker context inspect --format '{{.Endpoints.docker.Host}}')
case "$endpoint" in
  unix://*|npipe://*) ;;
  *) echo "Select a local Docker socket to scan this commit." >&2; exit 1 ;;
esac
unset BUILDX_BUILDER

# A stopped Docker Desktop can leave the default socket dangling on macOS.
if [[ "$endpoint" == unix:///var/run/docker.sock && ! -S /var/run/docker.sock &&
      -z "${DOCKER_HOST:-}" && -z "${DOCKER_CONTEXT:-}" &&
      -S "$HOME/.colima/default/docker.sock" ]]; then
  export DOCKER_HOST="unix://$HOME/.colima/default/docker.sock"
fi

# Only dependency inputs go to the networked build. Render the commit offline.
context=$(mktemp -d)
trap 'rm -rf "$context"' EXIT
mkdir "$context/dependencies"
git archive "$revision" package.json pnpm-workspace.yaml pnpm-lock.yaml \
  apps/prototype/package.json apps/prototype/digitalkhatt/word-measurements.patch \
  'packages/*/package.json' supabase/functions/package.json | tar -xf - -C "$context/dependencies"
cp scripts/prototype-e2e/scan.Dockerfile "$context/Dockerfile"
cp apps/prototype/playwright.linux-design.config.ts "$context/"
image=$(docker build --quiet "$context")

git archive "$revision" apps/prototype packages supabase/functions scripts/pages-preview tsconfig.strict.json |
  docker run --rm -i --network none --cap-drop ALL --security-opt no-new-privileges \
    --shm-size 512m --init -e GITHUB_SHA="$revision" "$image"
