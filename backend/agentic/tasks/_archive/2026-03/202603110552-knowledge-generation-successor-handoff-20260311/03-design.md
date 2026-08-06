# Design: 202603110552-knowledge-generation-successor-handoff-20260311

## Options Considered

### Option A: only add a short closure note to the latest phase

Pros:

- minimal effort

Cons:

- still scattered
- does not solve program-level handoff

### Option B: add a dedicated successor handoff compass

Pros:

- centralizes current goal, verified facts, and next action
- easy for a successor to start from
- low risk

Cons:

- duplicates small amounts of already documented information

## Selected Option

Option B.

## Content Structure

The handoff compass should include:

- overall goal
- current architecture/state
- completed areas
- runtime facts and verified IDs
- important code locations
- most relevant recent closure docs
- next recommended task
- cautions for the dirty workspace

## Compatibility

- documentation-only
- no runtime impact

## Rollback

- remove the handoff document directory if needed

## Verification Plan

- confirm file creation
- confirm facts align with current workspace and recent verified runs
