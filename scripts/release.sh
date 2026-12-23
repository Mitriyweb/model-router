#!/usr/bin/env sh

set -eu

bump_type="${1:-}"
case "$bump_type" in
  major|minor|patch) ;;
  *)
    printf 'Usage: bun run release -- <major|minor|patch>\n' >&2
    exit 1
    ;;
esac

command -v git >/dev/null 2>&1 || { printf 'git is required\n' >&2; exit 1; }

git diff --cached --quiet || { printf 'Staged changes exist; commit or unstage them first\n' >&2; exit 1; }
git diff --quiet || { printf 'Uncommitted changes exist; commit them before releasing\n' >&2; exit 1; }

bun run bump:version -- "$bump_type"
bun run verify

git add package.json
version="$(bun -e "console.log((await Bun.file('package.json').json()).version)")"
tag="v${version}"

if git rev-parse "$tag" >/dev/null 2>&1; then
  printf 'Tag %s already exists\n' "$tag" >&2
  exit 1
fi

git commit -m "chore: bump version to ${version}"
git pull --rebase origin main
git tag -a "$tag" -m "release ${tag}"
git push origin HEAD "$tag"

printf 'Pushed %s; GitHub Actions will build binaries and publish the release.\n' "$tag"
