#!/bin/sh
# Claude Code SessionStart hook. Tells herdr-core (0.1.23 or newer) how to
# start this Claude again, `claude <flags> --resume <session>` in its folder,
# so a terminal lost to a reboot or a crash comes back as this conversation
# rather than a bare shell. The core does the restarting; main.js stays as the
# fallback for terminals the core can't restart (opened before 0.1.23).
#
# How: an OSC 7577 resume report (herdr-core, `hc keep`), signed with the
# token the core gives each terminal, written to Claude's own terminal, since
# a hook has none of its own. The core keeps it while that Claude runs, drops
# it when Claude quits, and uses it when the terminal is lost.
#
# Outside a herdr-core terminal it does nothing, and it never stops Claude
# starting: every failure is a quiet exit 0.
#
# Settings (~/.claude/settings.json), under hooks.SessionStart:
#   { "hooks": [{ "type": "command", "command": "sh '<this file>'", "timeout": 10 }] }
#
# Also, for test/resume-hook.test.js:
#   claude-hook.sh --carry <claude's argv after "claude">  carried flags, one a line
#   claude-hook.sh --report <pid> <time> <argv...>          the report, signed with $OSC7577_TOKEN
#   claude-hook.sh --words <pid> < `hc get --json` output   that process's argv after argv[0], one a line

# A terminal label saying the core resumes this session: main.js leaves it be.
MARK=claude.resume.core

# Mirrors carryFlags in plan.js (test/resume-hook.test.js holds them to it):
# how each of Claude's options takes a value, and which aren't carried.
kind() {
  case "$1" in
    --agent|--agents|--append-system-prompt|--autocompact|--debug-file|--effort|--environment|--fallback-model|\
    --input-format|--json-schema|--max-budget-usd|--model|-n|--name|--output-format|--permission-mode|\
    --permission-prompts|--plugin-dir|--plugin-url|--remote-control-session-name-prefix|--session-id|\
    --setting-sources|--settings|--system-prompt|--system-prompt-snapshot) echo one ;;
    -d|--debug|--cloud|--from-pr|--prompt-suggestions|--remote-control|-r|--resume|--teleport|-w|--worktree) echo maybe ;;
    --add-dir|--allowedTools|--allowed-tools|--betas|--disallowedTools|--disallowed-tools|--file|--mcp-config|--tools) echo list ;;
    --allow-dangerously-skip-permissions|--ax-screen-reader|--bare|--brief|--chrome|-c|--continue|\
    --dangerously-skip-permissions|--desktop|--disable-slash-commands|--exclude-dynamic-system-prompt-sections|\
    --fork-session|--forward-subagent-text|-h|--help|--ide|--include-hook-events|--include-partial-messages|\
    --no-chrome|--no-session-persistence|-p|--print|--replay-user-messages|--restricted|--safe-mode|\
    --strict-mcp-config|--tmux|--verbose|-v|--version|--bg|--background) echo none ;;
    *) echo unknown ;;
  esac
}
dropped() {
  case "$1" in
    -r|--resume|-c|--continue|--session-id|--fork-session|--from-pr|--teleport|--cloud|--environment|-w|\
    --worktree|--tmux|-n|--name|--bg|--background|--desktop|-p|--print|--file|-h|--help|-v|--version|\
    --no-session-persistence) return 0 ;;
    *) return 1 ;;
  esac
}

# carry <word...>: the flags worth giving the resumed Claude, one a line.
# Nothing at all when a word it would carry has a control character in it.
carry() {
  out=
  bad=
  while [ $# -gt 0 ]; do
    w=$1; shift
    [ "$w" = "--" ] && break # the rest is the first message
    case "$w" in -) continue ;; -*) ;; *) continue ;; esac # the first message
    case "$w" in -*=*) name=${w%%=*}; eq=1 ;; *) name=$w; eq=0 ;; esac
    k=$(kind "$name")
    taken=
    unsafe=
    take "$w"
    if [ "$k" = one ] && [ $eq = 0 ]; then
      [ $# -gt 0 ] || continue # its value is missing: it would take the session id instead
      take "$1"; shift
    elif [ "$k" = maybe ] && [ $eq = 0 ] && [ $# -gt 0 ]; then
      case "$1" in -*) ;; *) take "$1"; shift ;; esac
    elif [ "$k" = list ]; then
      while [ $# -gt 0 ]; do
        case "$1" in -*) break ;; esac
        take "$1"; shift
      done
    fi
    if [ "$k" != unknown ] && ! dropped "$name"; then
      out=$out$taken
      [ -z "$unsafe" ] || bad=1
    fi
  done
  [ -n "$bad" ] || printf '%s' "$out"
}
# take <word>: adds a word to the option being read, noting one a line can't hold.
take() {
  case "$1" in *[[:cntrl:]]*) unsafe=1 ;; esac
  taken="$taken$1
"
}

# words <pid>: from `hc get --json` on stdin, the foreground program's
# arguments, one a line, when it is process <pid>. A word that is empty or
# has a control character in it (a first message often has new lines) comes
# as a lone \001: still a word, so the rest line up, and one carry refuses
# to pass on. Nothing when the input isn't what's expected.
words() {
  jq -r --argjson pid "$1" '
    .foreground | select(type == "object" and .pid == $pid) | .argv
    | select(type == "array" and length > 0 and all(.[]; type == "string")) | .[1:][]
    | if . == "" or test("[[:cntrl:]]") then "\u0001" else . end' 2>/dev/null
}

b64() { printf '%s' "$1" | base64 | tr -d '\r\n'; }

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then sha256sum; else shasum -a 256; fi
}

# report <pid> <time> <argv...>: the signed report that sets argv as the way
# to restart process <pid>. The core fills in the folder from that process.
report() {
  pid=$1; time=$2; shift 2
  words=
  for w in "$@"; do words="${words:+$words,}$(b64 "$w")"; done
  body="pid=$pid:time=$time:argv=$words"
  mac=$(printf '%s:%s' "$body" "$OSC7577_TOKEN" | sha256) || return 1
  # shellcheck disable=SC1003 # the frame ends in ESC and a backslash
  printf '\033]7577;%s:mac=%s\033\\' "$body" "${mac%% *}"
}

case "${1:-}" in
  --carry) shift; carry "$@"; exit 0 ;;
  --report) shift; report "$@"; exit $? ;;
  --words) words "$2"; exit 0 ;;
esac

input=$(cat)
[ -n "${OSC7577_TOKEN:-}" ] && [ -n "${HC_TERMINAL_ID:-}" ] || exit 0

session=$(printf '%s' "$input" | tr -d '\n' |
  sed -n 's/.*"session_id"[[:space:]]*:[[:space:]]*"\([0-9a-fA-F-]\{36\}\)".*/\1/p')
[ -n "$session" ] || exit 0

# This hook's Claude is its nearest ancestor with a session file. It has to
# be the Claude this session belongs to, interactive, and the program the
# terminal shows: a `claude -p` that a Claude runs as a tool inherits the
# token and fires this hook too, and must not replace its parent's report.
sessions=${CLAUDE_CONFIG_DIR:-$HOME/.claude}/sessions
pid=$PPID
i=0
while [ "$i" -lt 12 ] && [ "${pid:-0}" -gt 1 ] && [ ! -f "$sessions/$pid.json" ]; do
  pid=$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d ' ')
  i=$((i + 1))
done
case "$pid" in '' | *[!0-9]*) exit 0 ;; esac
[ -f "$sessions/$pid.json" ] || exit 0
grep -q '"kind"[[:space:]]*:[[:space:]]*"interactive"' "$sessions/$pid.json" || exit 0
# Claude writes the new id before it runs the hook; one more look covers a slow disk.
named() { grep -q "\"sessionId\"[[:space:]]*:[[:space:]]*\"$session\"" "$sessions/$pid.json" 2>/dev/null; }
named || { sleep 1; named; } || exit 0

# Claude's command line, exactly, from the core (see words). Without jq no
# flags are carried and the foreground check is skipped.
words=
if command -v jq >/dev/null 2>&1; then
  # Just after a start the core may not have looked yet: asked again, a few times.
  i=0
  while :; do
    got=$(hc get "$HC_TERMINAL_ID" --json 2>/dev/null) || exit 0
    front=$(printf '%s' "$got" | jq -r '.foreground.pid | select(type == "number")' 2>/dev/null) || front=
    [ -z "$front" ] && [ "$i" -lt 4 ] || break
    i=$((i + 1))
    sleep 1
  done
  [ "$front" = "$pid" ] || exit 0
  words=$(printf '%s' "$got" | words "$pid")
fi

tty=$(ps -o tty= -p "$pid" | tr -d ' ')
case "$tty" in '' | '?' | '??') exit 0 ;; esac
[ -w "/dev/$tty" ] || exit 0

flags=
if [ -n "$words" ]; then
  # shellcheck disable=SC2086 # one word a line, split on new lines only
  flags=$(old=$IFS; IFS='
'; set -f; set -- $words; set +f; IFS=$old; carry "$@")
fi

old=$IFS; IFS='
'
set -f
# shellcheck disable=SC2086 # one word a line, split on new lines only
set -- claude $flags --resume "$session"
set +f
IFS=$old

out=$(report "$pid" "$(date +%s)" "$@") || exit 0
printf '%s' "$out" > "/dev/$tty" 2>/dev/null || exit 0
hc label "$HC_TERMINAL_ID" "$MARK=$session" >/dev/null 2>&1
exit 0
