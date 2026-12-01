#!/bin/sh
# Track pull requests on the Herdr space this terminal is in: each shows as a
# line under the space in the Spaces list, with its number, state and the one
# thing still in its way (prs.js).
#   space-pr.sh add <PR url | owner/repo#n>...
#   space-pr.sh rm  <PR url | owner/repo#n>...
#   space-pr.sh add          with no PR: this branch's (asks `gh`)
# It only puts them in a label on this terminal; the Spaces list picks them up
# within a couple of seconds and clears the label. Made for agents: tell yours
# to run `add` after it opens a pull request.
set -eu

usage() { echo "usage: space-pr.sh add|rm [<PR url | owner/repo#n>...]" >&2; exit 2; }
[ $# -ge 1 ] || usage
case $1 in add) label=prs.add ;; rm) label=prs.rm ;; *) usage ;; esac
shift
[ -n "${HC_TERMINAL_ID:-}" ] || { echo "space-pr.sh: not in a Herdr terminal (no HC_TERMINAL_ID)" >&2; exit 1; }

if [ $# -eq 0 ]; then
  [ "$label" = prs.add ] || usage
  found=$(gh pr view --json url -q .url 2>/dev/null) || found=
  [ -n "$found" ] || { echo "space-pr.sh: this branch has no pull request that gh can see" >&2; exit 1; }
  set -- "$found"
fi

# Keep what's already waiting in the label: the list may not have taken it yet.
# Without jq the wait is lost, which only matters for two calls within a second or two.
was=
if command -v jq >/dev/null 2>&1; then
  was=$(hc get "$HC_TERMINAL_ID" --json 2>/dev/null | jq -r --arg k "$label" '.labels[$k] // ""' 2>/dev/null) || was=
fi
hc label "$HC_TERMINAL_ID" "$label=$(printf '%s %s' "$was" "$*" | sed 's/^ *//')" >/dev/null
printf '%s on this space: %s\n' "$([ "$label" = prs.add ] && echo tracking || echo untracking)" "$*"
