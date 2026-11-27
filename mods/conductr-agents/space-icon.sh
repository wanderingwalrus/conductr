#!/bin/sh
# Finds a repo's own icon for its space avatar.
# usage: space-icon.sh <folder> <herdr app home> <cache dir, relative to the app home>
# Prints two lines: the icon's path relative to the app home (empty: none), then
# the repo's name (empty: the folder isn't in a git repo). The icon is copied
# into the cache dir: an SVG as it is, anything else as a 64px PNG. The PNG
# needs macOS's sips; without it only SVG icons are found.
dir=${1:?folder}
apphome=${2:?app home}
out=${3:?cache dir}
root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)
if [ -z "$root" ] || [ "$root" = "$HOME" ]; then printf '\n\n'; exit 0; fi

# The repo's name, a worktree's too: the folder holding .git, or a bare repo's own name.
common=$(git -C "$dir" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)
case "$common" in
  */.git) name=$(basename "$(dirname "$common")") ;;
  */.bare) name=$(basename "$(dirname "$common")") ;;
  "") name=$(basename "$root") ;;
  *) name=$(basename "$common" .git) ;;
esac

# A stable name for the repo's cache files.
hash_of() {
  if command -v md5 >/dev/null 2>&1; then md5 -q -s "$1"
  else printf '%s' "$1" | cksum | tr -d ' '
  fi
}

icon() {
  # Tracked files only, best match first: an app's own icon, then touch icons,
  # sized icons, an iOS app icon, favicons, a logo. Nearer the root wins a tie.
  src=$(git -C "$root" ls-files 2>/dev/null | awk '
    {
      p = tolower($0)
      if (p ~ /(^|\/)(node_modules|vendor|fixtures?|tests?|__tests__|examples?|docs?)\//) next
      s = 0
      if (p ~ /(^|\/)app\/icon\.(png|svg)$/) s = 1
      else if (p ~ /(^|\/)apple-(touch-)?icon(-precomposed)?\.png$/) s = 2
      else if (p ~ /(^|\/)(app-?)?icon(-(1024|512|256|192))?\.(png|svg)$/) s = 3
      else if (p ~ /appicon\.appiconset\/[^\/]*\.png$/) s = 4
      else if (p ~ /(^|\/)favicon(-[0-9]+)?\.(png|svg)$/) s = 5
      else if (p ~ /(^|\/)logo\.(png|svg)$/) s = 6
      else if (p ~ /(^|\/)favicon\.ico$/) s = 7
      if (!s) next
      printf "%d\t%d\t%d\t%s\n", s, gsub(/\//, "/", p), length(p), $0
    }' | sort -t "$(printf '\t')" -k1,1n -k2,2n -k3,3n | head -1 | cut -f4-)
  [ -n "$src" ] && [ -f "$root/$src" ] || exit 0

  mkdir -p "$apphome/$out" || exit 0
  key=$(hash_of "$root")
  case "$src" in
    *.svg|*.SVG) ext=svg ;;
    *) ext=png; command -v sips >/dev/null 2>&1 || exit 0 ;;
  esac
  dest="$apphome/$out/$key.$ext"
  note="$apphome/$out/$key.src"

  # Made again only when the repo's icon is another file or a newer one.
  if [ ! -f "$dest" ] || [ "$(cat "$note" 2>/dev/null)" != "$src" ] || [ "$root/$src" -nt "$dest" ]; then
    rm -f "$apphome/$out/$key.png" "$apphome/$out/$key.svg"
    if [ "$ext" = svg ]; then
      cp "$root/$src" "$dest" || exit 0
    else
      sips -s format png -Z 64 "$root/$src" --out "$dest" >/dev/null 2>&1 || { rm -f "$dest"; exit 0; }
    fi
    printf '%s' "$src" > "$note"
  fi
  printf '%s\n' "$out/$key.$ext"
}

printf '%s\n%s\n' "$(icon)" "$name"
