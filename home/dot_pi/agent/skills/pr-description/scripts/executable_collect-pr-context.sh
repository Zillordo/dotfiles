#!/usr/bin/env bash
set -euo pipefail

usage() {
  cat <<'EOF'
Collect branch-comparison evidence for drafting a PR description.

Defaults:
  base: fxdev
  head: HEAD (checked-out branch/commit)

Usage:
  collect-pr-context.sh [base] [head]
  collect-pr-context.sh --base fxdev --head HEAD [--include-diff]

Environment:
  PR_DESC_MAX_COMMITS     max commits to print (default: 80)
  PR_DESC_MAX_DIFF_LINES  max full-diff lines when --include-diff is used (default: 1200)
EOF
}

base="fxdev"
head="HEAD"
include_diff=0
positional=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --base|-b)
      [[ $# -ge 2 ]] || { echo "error: --base requires a value" >&2; exit 2; }
      base="$2"
      shift 2
      ;;
    --head|-h)
      [[ $# -ge 2 ]] || { echo "error: --head requires a value" >&2; exit 2; }
      head="$2"
      shift 2
      ;;
    --include-diff)
      include_diff=1
      shift
      ;;
    --help)
      usage
      exit 0
      ;;
    --*)
      echo "error: unknown option: $1" >&2
      usage >&2
      exit 2
      ;;
    *)
      positional+=("$1")
      shift
      ;;
  esac
done

if [[ ${#positional[@]} -ge 1 ]]; then base="${positional[0]}"; fi
if [[ ${#positional[@]} -ge 2 ]]; then head="${positional[1]}"; fi
if [[ ${#positional[@]} -gt 2 ]]; then
  echo "error: too many positional arguments" >&2
  usage >&2
  exit 2
fi

root=$(git rev-parse --show-toplevel 2>/dev/null) || {
  echo "error: not inside a git repository" >&2
  exit 1
}
cd "$root"

resolve_ref() {
  local ref="$1"
  if git rev-parse --verify --quiet "${ref}^{commit}" >/dev/null; then
    printf '%s\n' "$ref"
    return 0
  fi
  if git rev-parse --verify --quiet "origin/${ref}^{commit}" >/dev/null; then
    printf '%s\n' "origin/$ref"
    return 0
  fi
  if git rev-parse --verify --quiet "refs/heads/${ref}^{commit}" >/dev/null; then
    printf '%s\n' "refs/heads/$ref"
    return 0
  fi
  if git rev-parse --verify --quiet "refs/remotes/origin/${ref}^{commit}" >/dev/null; then
    printf '%s\n' "refs/remotes/origin/$ref"
    return 0
  fi
  return 1
}

base_ref=$(resolve_ref "$base") || {
  echo "error: could not resolve base branch/ref '$base'" >&2
  echo "hint: fetch refs or pass --base <existing-ref>" >&2
  exit 1
}
head_ref=$(resolve_ref "$head") || {
  echo "error: could not resolve head branch/ref '$head'" >&2
  exit 1
}

merge_base=$(git merge-base "$base_ref" "$head_ref") || {
  echo "error: could not compute merge-base for '$base_ref' and '$head_ref'" >&2
  exit 1
}

current_branch=$(git rev-parse --abbrev-ref HEAD)
base_sha=$(git rev-parse --short "$base_ref")
head_sha=$(git rev-parse --short "$head_ref")
merge_base_short=$(git rev-parse --short "$merge_base")
commit_count=$(git rev-list --count "$merge_base..$head_ref")
changed_count=$(git diff --name-only "$merge_base" "$head_ref" | wc -l | tr -d ' ')
max_commits=${PR_DESC_MAX_COMMITS:-80}
max_diff_lines=${PR_DESC_MAX_DIFF_LINES:-1200}

printf '# PR comparison context\n\n'
printf -- '- Repository: `%s`\n' "$(basename "$root")"
printf -- '- Current branch: `%s`\n' "$current_branch"
printf -- '- Base: `%s` (`%s`)\n' "$base_ref" "$base_sha"
printf -- '- Head: `%s` (`%s`)\n' "$head_ref" "$head_sha"
printf -- '- Merge-base: `%s`\n' "$merge_base_short"
printf -- '- Commits in PR range: `%s`\n' "$commit_count"
printf -- '- Changed files: `%s`\n\n' "$changed_count"

printf '## Working tree note\n\n'
if [[ -n "$(git status --short)" ]]; then
  printf 'Working tree has uncommitted changes. They are **not** included in the branch comparison unless already committed.\n\n'
  git status --short | sed 's/^/- `/' | sed 's/$/`/' | sed -n '1,40p'
  if [[ $(git status --short | wc -l | tr -d ' ') -gt 40 ]]; then
    printf -- '- ... additional uncommitted changes omitted ...\n'
  fi
else
  printf 'Working tree is clean.\n'
fi
printf '\n'

printf '## Issue keys / ticket hints\n\n'
issue_keys=$({ printf '%s\n' "$current_branch" "$base" "$head"; git log --pretty=format:%s "$merge_base..$head_ref"; } | grep -Eo '[A-Z][A-Z0-9]+-[0-9]+' | sort -u || true)
if [[ -n "$issue_keys" ]]; then
  printf '%s\n' "$issue_keys" | sed 's/^/- /'
else
  printf 'No Jira-style issue keys found in branch name or commit subjects.\n'
fi
printf '\n'

printf '## Commits unique to head\n\n'
if [[ "$commit_count" -eq 0 ]]; then
  printf 'No commits found in `%s..%s`.\n' "$merge_base_short" "$head_ref"
else
  git log --no-merges --date=short --pretty=format:'- `%h` %ad %s (%an)' "$merge_base..$head_ref" | sed -n "1,${max_commits}p"
  printf '\n'
  if [[ "$commit_count" -gt "$max_commits" ]]; then
    printf -- '- ... %s additional commits omitted ...\n' "$((commit_count - max_commits))"
  fi
fi
printf '\n'

printf '## Diff stat\n\n'
if [[ "$changed_count" -eq 0 ]]; then
  printf 'No file changes found.\n'
else
  git diff --find-renames --stat "$merge_base" "$head_ref"
fi
printf '\n\n'

printf '## Changed files\n\n'
if [[ "$changed_count" -eq 0 ]]; then
  printf 'No changed files.\n'
else
  git diff --name-status --find-renames "$merge_base" "$head_ref" | sed 's/^/- `/' | sed 's/$/`/'
fi
printf '\n'

printf '## Directory impact\n\n'
if [[ "$changed_count" -eq 0 ]]; then
  printf 'No directory impact.\n'
else
  git diff --name-only "$merge_base" "$head_ref" \
    | awk -F/ '{ if (NF == 1) print "."; else if (NF == 2) print $1; else print $1 "/" $2; }' \
    | sort | uniq -c | sort -nr \
    | awk '{ count=$1; $1=""; sub(/^ /, ""); printf "- `%s`: %s files\n", $0, count }'
fi
printf '\n'

printf '## File type impact\n\n'
if [[ "$changed_count" -eq 0 ]]; then
  printf 'No file type impact.\n'
else
  git diff --name-only "$merge_base" "$head_ref" \
    | awk '
      function ext(path) {
        n=split(path, parts, "/"); file=parts[n];
        if (file !~ /\./) return "(none)";
        sub(/^.*\./, ".", file);
        return file;
      }
      { print ext($0) }
    ' \
    | sort | uniq -c | sort -nr \
    | awk '{ count=$1; $1=""; sub(/^ /, ""); printf "- `%s`: %s files\n", $0, count }'
fi
printf '\n'

printf '## Review-relevant changed files\n\n'
relevant=$(git diff --name-only "$merge_base" "$head_ref" | grep -Ei '(^|/)(package.json|package-lock.json|pnpm-lock.yaml|yarn.lock|bun.lockb|vite.config|webpack|rollup|tsconfig|eslint|prettier|Dockerfile|docker-compose|\.env|README|CHANGELOG|docs/|migrations?/|schema|routes?|api|client|service|store|hook|component|e2e|cypress|playwright)|\.(test|spec)\.[^.]+$|/(tests?|__tests__)/' || true)
if [[ -n "$relevant" ]]; then
  printf '%s\n' "$relevant" | sed 's/^/- `/' | sed 's/$/`/'
else
  printf 'No obvious review-relevant config/test/doc/API files detected by filename. Inspect changed files manually.\n'
fi
printf '\n'

printf '## Tests/docs detected\n\n'
test_files=$(git diff --name-only "$merge_base" "$head_ref" | grep -Ei '(^|/)(__tests__|tests?|e2e|cypress|playwright)|\.(test|spec)\.[^.]+$' || true)
doc_files=$(git diff --name-only "$merge_base" "$head_ref" | grep -Ei '(^|/)(README|CHANGELOG|docs/)|\.mdx?$' || true)
if [[ -n "$test_files" ]]; then
  printf 'Test-related files:\n'
  printf '%s\n' "$test_files" | sed 's/^/- `/' | sed 's/$/`/'
else
  printf 'No test-related files detected by filename.\n'
fi
printf '\n'
if [[ -n "$doc_files" ]]; then
  printf 'Documentation-related files:\n'
  printf '%s\n' "$doc_files" | sed 's/^/- `/' | sed 's/$/`/'
else
  printf 'No documentation-related files detected by filename.\n'
fi
printf '\n'

if [[ "$include_diff" -eq 1 ]]; then
  printf '## Full diff excerpt\n\n'
  printf 'Showing at most %s lines. Increase PR_DESC_MAX_DIFF_LINES if needed.\n\n' "$max_diff_lines"
  printf '```diff\n'
  git diff --find-renames "$merge_base" "$head_ref" | sed -n "1,${max_diff_lines}p"
  printf '\n```\n'
  total_diff_lines=$(git diff --find-renames "$merge_base" "$head_ref" | wc -l | tr -d ' ')
  if [[ "$total_diff_lines" -gt "$max_diff_lines" ]]; then
    printf '\nDiff truncated: %s of %s lines shown.\n' "$max_diff_lines" "$total_diff_lines"
  fi
else
  printf '## Full diff\n\n'
  printf 'Not included by default. Re-run with `--include-diff` for a bounded diff excerpt, or inspect focused files manually.\n'
fi
