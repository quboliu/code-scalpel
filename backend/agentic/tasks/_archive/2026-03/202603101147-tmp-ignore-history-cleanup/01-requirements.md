# tmp Ignore and History Cleanup - Requirements

## Background

The repository currently contains a local `.tmp/` directory with CLI/runtime artifacts. The user wants:

- `.tmp/` ignored by Git
- `.tmp/` cleaned from Git history

## Goals

- Prevent future `.tmp/` artifacts from being picked up by `git status` / `git add`
- Verify whether `.tmp/` has polluted reachable Git history
- Remove `.tmp/` from index/history if it actually exists there

## Non-goals

- Cleaning arbitrary other temporary directories
- Rewriting unrelated repository history
- Deleting local `.tmp/` data unless needed

## Inputs

- Current `.gitignore`
- Current worktree state
- Reachable Git object/history graph

## Outputs

- Updated `.gitignore` with `.tmp/`
- Verification evidence showing whether `.tmp/` is or is not in current/history tracking
- History cleanup only if contamination is confirmed

## Constraints

- Must avoid unnecessary destructive history rewrites
- Must preserve unrelated user changes in the dirty worktree
- Must document the exact finding if no history rewrite is needed

## Risks

- History rewriting is high risk and disruptive if performed unnecessarily
- Root-owned files under `.tmp/` can interfere with Git operations if not ignored

## Acceptance criteria

- `.tmp/` is ignored by Git
- Git no longer attempts to add `.tmp/` artifacts
- If `.tmp/` exists in reachable history, cleanup is performed and documented
- If `.tmp/` does not exist in reachable history, that fact is explicitly verified and documented
