# tmp Ignore and History Cleanup - Current State

## Current `.gitignore`

The current `.gitignore` does not ignore `.tmp/`.

## Worktree state

- `.tmp/` currently appears as an untracked path in `git status`
- `.tmp/cli-config/config.json` is owned by `root:root` with mode `600`
- this unreadable file triggered the earlier `git add -A` failure

## Tracking state

Checks performed:

- `git ls-files .tmp`
- `git log --stat -- .tmp`
- `git rev-list --all --objects | rg '(^| )\\.tmp/'`

Results:

- `.tmp/` is not currently tracked in the index
- `.tmp/` does not appear in reachable commit history
- `.tmp/` does not appear in reachable Git objects listed by `rev-list --all --objects`

## Conclusion

The actual problem is a future-ignore problem, not a history-rewrite problem. There is no confirmed reachable-history contamination to clean.
