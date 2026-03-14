# Knowledge Generation Handoff Compass Design

## Candidate options

### Option A - Only write another closure-style document

Pros:

- consistent with existing docs

Cons:

- not optimized for fast handoff
- successor still has to extract “what now / what next” manually

### Option B - Write a dedicated handoff compass markdown plus the required workflow docs

Pros:

- gives the successor a single entrypoint
- preserves repository process compliance
- keeps the actual handoff content focused

Cons:

- one extra document to maintain

## Chosen approach

Choose Option B.

## Output design

Create:

- `docs/change/202603110323-knowledge-generation-handoff-compass/compass.md`

Content sections:

- current mainline status
- what is already working
- key modules/files
- operational caveats
- immediate next step
- suggested execution order for the successor

## Compatibility impact

- documentation only
- no code or deployment impact

## Rollback plan

1. remove the handoff compass document
2. remove this task’s documentation folder

## Validation plan

- cross-check the compass against the latest generation closure docs
- ensure all referenced files and docs exist in the repository
