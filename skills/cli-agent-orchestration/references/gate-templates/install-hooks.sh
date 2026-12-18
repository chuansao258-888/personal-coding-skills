#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
SOURCE_DIR="$SCRIPT_DIR/hooks"

COMMON=$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null || true)
if [ -z "$COMMON" ]; then
  COMMON=$(git rev-parse --git-common-dir 2>/dev/null) || {
    echo "install-hooks.sh: must run inside a git repository" >&2
    exit 1
  }
  case "$COMMON" in
    /*|[A-Za-z]:*) ;;
    *) COMMON="$PWD/$COMMON" ;;
  esac
fi
HOOKS_DIR="$COMMON/hooks"
mkdir -p "$HOOKS_DIR"

for name in pre-commit commit-msg pre-merge-commit; do
  src="$SOURCE_DIR/$name"
  if [ ! -f "$src" ]; then
    echo "install-hooks.sh: hook template missing: $src" >&2
    exit 1
  fi
  dst="$HOOKS_DIR/$name"
  tmp="$dst.tmp.$$"
  sed 's/\r$//' "$src" > "$tmp"
  if [ -f "$dst" ] && ! cmp -s "$tmp" "$dst"; then
    backup="$dst.backup"
    i=1
    while [ -e "$backup" ]; do
      backup="$dst.backup.$i"
      i=$((i + 1))
    done
    cp "$dst" "$backup"
    echo "Backed up existing $name -> $backup"
  fi
  mv "$tmp" "$dst"
  chmod +x "$dst"
  if [ ! -x "$dst" ]; then
    echo "install-hooks.sh: hook is not executable: $dst" >&2
    exit 1
  fi
  echo "Installed $name -> $dst"
done

echo "Hooks installed into $HOOKS_DIR"
