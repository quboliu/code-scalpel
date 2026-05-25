# tmp Ignore and History Cleanup - Design

## Candidate approaches

### Option A - Add `.tmp/` to `.gitignore` only

Pros:

- solves the immediate Git UX problem
- no history risk

Cons:

- insufficient if `.tmp/` had already been committed

### Option B - Rewrite history unconditionally

Pros:

- guarantees removal if contamination exists

Cons:

- unnecessary and risky when no contamination is present
- disruptive for collaborators

### Option C - Verify first, then take the minimum necessary action

Pros:

- correct and low risk
- satisfies the requirement with evidence

Cons:

- requires a little more analysis

## Selected approach

Option C.

## Planned changes

1. Add `.tmp/` to `.gitignore`
2. Re-check ignore behavior
3. Do not rewrite history unless `.tmp/` is actually found in reachable history

## History cleanup decision

Based on current verification, no reachable-history rewrite should be performed because:

- `.tmp/` is absent from the current index
- `.tmp/` is absent from reachable commits and objects

## Rollback

- Revert the `.gitignore` change if needed
- No Git history rollback is needed because no rewrite is planned

## Verification plan

- confirm `.tmp/` is ignored with `git check-ignore`
- confirm `.tmp/` no longer appears as untracked in `git status --short .tmp`
- document that no history rewrite was required
