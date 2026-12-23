#!/usr/bin/env bash
# =============================================================================
# wait-database.sh: wait until this commit's database change is on the
# database, before the new screens go out.
#
# Why: the second agent, 2026-12-23. The deploy and the database change both
# started on the same push. For about a minute new screens asked an old database
# for columns it did not have, so no bill showed. If the database refused the
# change, that would have lasted.
#
# Usage:  scripts/wait-database.sh <testing or main> <full commit id>
# Used by .github/workflows/deploy.yml, which gives it GH_TOKEN.
#
# Never: let the screens go out after a database change that failed.
# =============================================================================
set -euo pipefail
BRANCH="${1:?Give the branch}"
SHA="${2:?Give the commit}"
REPO="${GITHUB_REPOSITORY:-billiondollarprof/rhema}"
if [ "$BRANCH" = "main" ]; then FILE="db-live.yml"; else FILE="db-testing.yml"; fi

# The newest run of the database workflow for this commit: "status result",
# or nothing when this push had no database change.
run_now() {
  gh api "repos/$REPO/actions/workflows/$FILE/runs?head_sha=$SHA&per_page=1" \
    -q '.workflow_runs[0] // empty | "\(.status) \(.conclusion)"'
}

# ===== 1. Is there one? By now the build took a minute, so it would show. =====
if [ -z "$(run_now)" ]; then
  echo "This push has no database change."
  exit 0
fi

# ===== 2. Wait for it, up to 15 minutes =====
for attempt in $(seq 1 90); do
  now="$(run_now)"
  case "$now" in
    "completed success") echo "The database change is done."; exit 0 ;;
    completed*) echo "The database change did not go through ($now). Nothing is deployed."; exit 1 ;;
  esac
  sleep 10
done
echo "The database change is still running after 15 minutes. Nothing is deployed."
exit 1
