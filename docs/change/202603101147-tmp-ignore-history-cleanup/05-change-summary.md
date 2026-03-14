# tmp Ignore and History Cleanup - Change Summary

## What changed

- Added `.tmp/` to `.gitignore`

## Why

- `.tmp/` contains local temporary/runtime artifacts and should never be staged
- a root-owned file inside `.tmp/` caused `git add -A` to fail

## Files changed

- `.gitignore`

## History cleanup decision

- Verified that `.tmp/` is not present in reachable Git history
- Therefore no history rewrite was executed

## Config / API / data impact

- No application config change
- No API change
- No database change

## Known limitation

- Root-owned files still physically exist under `.tmp/`, but they are ignored now
- If you want those cleaned from disk too, they should be removed or ownership-fixed separately
