# Fix Compass 02

## Identity

- Date: 2026-03-09
- Scope: Platform CLI command parsing
- Symptom: `code-scalpel projects upload <project-id> --file ...` was rejected with a usage error
- Severity: High
- Status: Fixed

## Field Signal

- The documented upload command failed immediately even with a valid project ID and ZIP path.
- The same parsing pattern also affected `projects analyze`, `projects graph`, `projects jobs`, `projects files tree`, `projects files content`, and `jobs get` when flags appeared after the leading positional ID.

## Root Cause

- The implementation used Go's standard `flag` parser directly on command arguments.
- `flag.FlagSet.Parse` stops at the first non-flag argument, so a command shaped like `<id> --flag value` leaves later flags unparsed.
- The documentation promised a `gh`-style command format, but the parser behavior did not support it.

## Repair

- Added `parseFlagSetWithLeadingArgs` to preserve one leading positional argument and continue parsing the remaining flags.
- Applied the helper to project and job commands that take an ID before flags.
- Added a small `firstArg` accessor so both invocation styles continue to work.

## Verification

- The command contract now supports both:
  - `code-scalpel projects upload <project-id> --file ./source.zip`
  - `code-scalpel projects upload --file ./source.zip <project-id>`
- The same compatibility now applies to the other ID-based platform commands.

## Prevention

- Treat CLI syntax in docs as an API contract and test it exactly as documented.
- Avoid raw `flag.Parse` for subcommands that mix leading positional identifiers with later flags unless arguments are normalized first.
