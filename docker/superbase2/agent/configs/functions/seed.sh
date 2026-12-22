#!/bin/sh
# Installs the default Edge Functions router into the functions volume ($1).
# A router the user edited is never overwritten: main/.sb2-default records the
# checksum of the index.ts installed here, and the two hashes below are the
# defaults shipped before that file existed.
set -eu

src=$(dirname "$0")
dst=$1
index="$dst/main/index.ts"
record="$dst/main/.sb2-default"

checksum() { sha256sum "$1" | cut -d' ' -f1; }

is_default() {
    [ -f "$index" ] || return 0
    current=$(checksum "$index")
    case "$current" in
        b4a593b1bcac5b6b4822931baa3d4854dad82c809776a1b09cce6c8bfe4654ff | \
        ebc598e3d904489894cc56715d90eab02076b333048a9a44962e316526db5f7c) return 0 ;;
    esac
    [ -f "$record" ] && [ "$current" = "$(cat "$record")" ]
}

mkdir -p "$dst/main"
if is_default; then
    cp -R "$src/main/." "$dst/main/"
    checksum "$index" > "$record"
    echo "[functions-init] Installed the default router"
else
    # The runtime is started with --event-worker main/events and fails without
    # it, so a customized router still needs the files next to it.
    (cd "$src/main" && find . -type f) | while read -r file; do
        [ -e "$dst/main/$file" ] && continue
        mkdir -p "$(dirname "$dst/main/$file")"
        cp "$src/main/$file" "$dst/main/$file"
    done
    echo "[functions-init] Kept the customized main/index.ts"
fi
[ -e "$dst/deno.jsonc" ] || cp "$src/deno.jsonc" "$dst/deno.jsonc"
