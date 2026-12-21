#!/bin/bash
#
# Cut a SuperBase² release (maintainers only). Run on the development branch
# after the release has been tested there:
#
#   ./release.sh 0.2.0
#
# Pins the Studio image to :<version> in every compose file, commits, tags
# sb2-v<version>, and pushes development and the tag. CI then builds the
# Studio image, fast-forwards master to the tag, and publishes the GitHub
# release with the version's CHANGELOG.md section as its notes.

set -euo pipefail

die() { echo "Error: $*" >&2; exit 1; }

version="${1:-}"
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "usage: $0 <major.minor.patch>"
tag="sb2-v$version"

cd "$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --show-toplevel)"

compose_files=(
    docker/docker-compose.coolify.yml
    docker/docker-compose.superbase2.yml
    docker/superbase2/docker-compose.standalone.yml
)

[ "$(git rev-parse --abbrev-ref HEAD)" = development ] || die "release from the development branch."
[ -z "$(git status --porcelain --untracked-files=no)" ] || die "commit or stash your changes first."
grep -qx "## $version" docker/superbase2/CHANGELOG.md \
    || die "add a '## $version' section to docker/superbase2/CHANGELOG.md first."

git fetch -q --tags origin master development
git rev-parse -q --verify "refs/tags/$tag" >/dev/null && die "$tag already exists."
latest=$(git tag -l 'sb2-v*' --sort=-v:refname | head -n 1)
if [ -n "$latest" ] && [ "$(printf '%s\n' "${latest#sb2-v}" "$version" | sort -V | tail -n 1)" != "$version" ]; then
    die "$version is not newer than the latest release ($latest)."
fi
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/development)" ] \
    || die "development differs from origin/development; push or pull first."
# CI only fast-forwards master, so a release must contain everything on it.
git merge-base --is-ancestor origin/master HEAD \
    || die "origin/master is not an ancestor of development; CI can't fast-forward it to $tag."

sed -i -E "s/(superbase2-studio:\\\$\\{STUDIO_IMAGE_TAG:-)[^}]*\\}/\\1$version}/" "${compose_files[@]}"
for f in "${compose_files[@]}"; do
    grep -qF "superbase2-studio:\${STUDIO_IMAGE_TAG:-$version}" "$f" || die "could not pin Studio in $f."
done
if ! git diff --quiet -- "${compose_files[@]}"; then
    git commit -q -m "chore(sb2): release $version" -- "${compose_files[@]}"
fi
git tag -a "$tag" -m "SuperBase² $version"
git push --atomic origin development "refs/tags/$tag"

echo "Pushed $tag. CI builds the Studio image, then moves master and publishes the release:"
echo "  gh run watch \$(gh run list --workflow build-studio-image.yml --branch $tag --limit 1 --json databaseId -q '.[0].databaseId')"
