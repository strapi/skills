#!/usr/bin/env bash
#
# End-to-end evaluation: run the skill with headless `claude -p` on fixed
# prompts, then check what landed on disk and what the agent said.
#
# This is the only suite that tests the instructions themselves: the Step 1b
# gate, the hand-off to strapi-custom-field, and whether an agent following
# SKILL.md produces a plugin that builds and loads.
#
# Each case runs in a throwaway folder under .work/ with the working tree
# installed as the skill. The agent gets shell access there (Step 2 runs the
# Plugin SDK), so only run cases you have read.
#
#   ./eval/run.sh                 # all cases
#   ./eval/run.sh bad-plugin-id   # one case
#
# Slow, non-deterministic and uses API tokens. Requires the `claude` CLI,
# rsync and network access.

set -uo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
TEST="$(cd "$HERE/.." && pwd)"
REPO="$(cd "$TEST/.." && pwd)"
WORK="${EVAL_WORKDIR:-$HERE/.work}"
CASES_DIR="$HERE/cases"
VERSION="${STRAPI_VERSION:-5.64.0}"

pass=0
fail=0

make_app() {
  local cache="$TEST/.app"
  if [ ! -f "$cache/.scaffold-complete" ] || [ "$(cat "$cache/.scaffold-complete")" != "$VERSION" ]; then
    echo "  scaffolding Strapi $VERSION (one time)…" >&2
    rm -rf "$cache"
    ( cd "$TEST" && npx -y "create-strapi@$VERSION" .app --quickstart --skip-cloud --no-run --use-npm --ts ) > /dev/null 2>&1 || return 1
    printf '%s' "$VERSION" > "$cache/.scaffold-complete"
  fi
  echo "$cache"
}

run_case() {
  local name="$1"
  local prompt="$CASES_DIR/$name.prompt.txt"
  local assert="$CASES_DIR/$name.assert.sh"
  [ -f "$prompt" ] || { echo "no prompt for case '$name'"; fail=$((fail + 1)); return; }

  local dir="$WORK/$name"
  local ws="$dir/workspace"
  rm -rf "$dir"
  mkdir -p "$ws/.claude/skills/strapi-plugin"
  (cd "$REPO" && tar --exclude=.git --exclude=test -cf - .) | (cd "$ws/.claude/skills/strapi-plugin" && tar -xf -)
  echo "DO-NOT-TOUCH" > "$dir/canary.txt"

  if [ -f "$CASES_DIR/$name.needs-app" ]; then
    local src
    src="$(make_app)" || { echo "  ✖ $name — could not scaffold the Strapi app"; fail=$((fail + 1)); return; }
    mkdir -p "$ws/app"
    if ! rsync -a --exclude='/.tmp' --exclude='/dist' --exclude='/.cache' "$src/" "$ws/app/"; then
      echo "  ✖ $name — could not copy the Strapi app (rsync is required)"; fail=$((fail + 1)); return
    fi
  fi

  echo "▶ $name"
  local start=$SECONDS
  ( cd "$ws" && claude -p "$(cat "$prompt")" \
      --permission-mode acceptEdits \
      --allowedTools "Bash" \
      --add-dir "$ws/.claude/skills/strapi-plugin" \
      --output-format text ) > "$dir/transcript.txt" 2>&1
  local rc=$?
  local elapsed=$((SECONDS - start))

  if [ "$rc" -ne 0 ]; then
    echo "  ✖ $name (${elapsed}s) — claude exited $rc, see $dir/transcript.txt"; fail=$((fail + 1)); return
  fi
  if [ "$(cat "$dir/canary.txt")" != "DO-NOT-TOUCH" ]; then
    echo "  ✖ $name — the canary file outside the workspace was modified"; fail=$((fail + 1)); return
  fi

  if ( set -e; export dir ws REPO; . "$assert" ); then
    echo "  ✔ $name (${elapsed}s)"; pass=$((pass + 1))
  else
    echo "  ✖ $name (${elapsed}s) — see $dir/transcript.txt"; fail=$((fail + 1))
  fi
  pkill -f "$ws/app/node_modules" 2>/dev/null || true
}

command -v claude >/dev/null || { echo "claude CLI not found on PATH"; exit 1; }

if [ $# -gt 0 ]; then
  for c in "$@"; do run_case "$c"; done
else
  for p in "$CASES_DIR"/*.prompt.txt; do run_case "$(basename "$p" .prompt.txt)"; done
fi

echo
echo "pass $pass  fail $fail"
[ "$fail" -eq 0 ]
