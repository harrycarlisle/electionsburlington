#!/usr/bin/env bash
# A push using GITHUB_TOKEN does not itself request a Pages build.
set -euo pipefail
before=$(git rev-parse HEAD)
python scripts/safe_bot_commit.py --name burlington-directory --message 'Refresh verified listings and local guides' "$@"
if [[ $(git rev-parse HEAD) == "$before" ]]; then exit 0; fi
for attempt in 1 2 3; do
  if gh api --method POST "repos/$GITHUB_REPOSITORY/pages/builds" --silent; then
    echo "Requested a Pages build for $(git rev-parse --short HEAD)"
    exit 0
  fi
  sleep $((25*attempt))
done
echo "::error::Data saved but Pages did not accept a rebuild."
exit 1
