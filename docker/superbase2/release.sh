#!/bin/bash
#
# Cut a SuperBase² release (maintainers only). Run on the development branch
# after the release has been tested there:
#
#   ./release.sh 0.2.0-rc.1   # release candidate, to test on development
#   ./release.sh 0.2.0
#
# Pins the Studio image to :<version> in every compose file, commits, tags
# sb2-v<version>, and pushes development and the tag. CI then builds the
# Studio image, fast-forwards master to the tag, and publishes the GitHub
# release with the version's CHANGELOG.md section as its notes. A release
# candidate gets its image and a GitHub pre-release, but master, :latest and
# the dashboard banner (which ignores pre-releases) stay as they are. Both
# move the release-test branch, which the maintainer's test deployment tracks.

set -euo pipefail

die() { echo "Error: $*" >&2; exit 1; }

version="${1:-}"
[[ $version =~ ^([0-9]+\.[0-9]+\.[0-9]+)(-rc\.[0-9]+)?$ ]] \
    || die "usage: $0 <major.minor.patch>[-rc.N]"
base="${BASH_REMATCH[1]}"
candidate="${BASH_REMATCH[2]}"
tag="sb2-v$version"

cd "$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"

compose_files=(
    docker/docker-compose.coolify.yml
    docker/docker-compose.superbase2.yml
    docker/superbase2/docker-compose.standalone.yml
)

[ "$(git rev-parse --abbrev-ref HEAD)" = development ] || die "release from the development branch."
[ -z "$(git status --porcelain --untracked-files=no)" ] || die "commit or stash your changes first."
grep -qx "## $base" docker/superbase2/CHANGELOG.md \
    || die "add a '## $base' section to docker/superbase2/CHANGELOG.md first."

git fetch -q --tags origin master development
git rev-parse -q --verify "refs/tags/$tag" >/dev/null && die "$tag already exists."
latest=$(git tag -l 'sb2-v*' --sort=-v:refname | grep -v -- '-rc\.' | head -n 1 || true)
if [ -n "$latest" ] && { [ "${latest#sb2-v}" = "$base" ] \
    || [ "$(printf '%s\n' "${latest#sb2-v}" "$base" | sort -V | tail -n 1)" != "$base" ]; }; then
    die "$base is not newer than the latest release ($latest)."
fi
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/development)" ] \
    || die "development differs from origin/development; push or pull first."
# CI only fast-forwards master, so a release must contain everything on it.
if [ -z "$candidate" ]; then
    git merge-base --is-ancestor origin/master HEAD \
        || die "origin/master is not an ancestor of development; CI can't fast-forward it to $tag."
fi

pin_studio() {
    sed -i -E "s/(superbase2-studio:\\\$\\{STUDIO_IMAGE_TAG:-)[^}]*\\}/\\1$1}/" "${compose_files[@]}"
    for f in "${compose_files[@]}"; do
        grep -qF "superbase2-studio:\${STUDIO_IMAGE_TAG:-$1}" "$f" || die "could not pin Studio to $1 in $f."
    done
}

pin_studio "$version"
git commit -q -m "chore(sb2): release $version" -- "${compose_files[@]}"
git tag -a "$tag" -m "SuperBase² $version"
# Only the tagged commit pins the release. development goes straight back to
# the image CI builds from it, so a deployment tracking development runs its
# latest Studio with no STUDIO_IMAGE_TAG override.
pin_studio development
git commit -q -m "chore(sb2): back to :development images after $version" -- "${compose_files[@]}"
git push --atomic origin development "refs/tags/$tag"

if [ -n "$candidate" ]; then
    echo "Pushed $tag. CI builds :$version, publishes a pre-release and moves release-test; master doesn't move."
    echo "Redeploy the app that tracks release-test to test it."
else
    echo "Pushed $tag. CI builds the Studio image, then moves master and publishes the release:"
fi
echo "  gh run watch \$(gh run list --workflow build-studio-image.yml --branch $tag --limit 1 --json databaseId -q '.[0].databaseId')"
