Model/task: continue the same Kimi K3 session for T5-E correction.

Working directory:
/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops

Required branch:
feat/202607192147-kimi-uiux-lane-c-t5e-profile-rails

You already implemented T5-E. Codex audit found two defects that must be corrected before acceptance.

Read scope:
- src/app/(dashboard)/codesets/[id]/_components/ProfileCardReader.tsx
- src/app/(dashboard)/codesets/[id]/_components/ProfilePaneChrome.tsx
- src/app/(dashboard)/codesets/[id]/_components/ProfileSourceRail.tsx (read-only comparison only)
- src/app/(dashboard)/codesets/[id]/_components/ProfileReaderStyleMenu.tsx (read-only comparison only)
- messages/*.json
- src/__tests__/codesets/profile-card-reader-rails.test.tsx
- agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5e-profile-rails.md

Writable scope:
- src/app/(dashboard)/codesets/[id]/_components/ProfileCardReader.tsx
- messages/*.json, only if you need a small i18n key for the restored file-count meta
- src/__tests__/codesets/profile-card-reader-rails.test.tsx
- agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5e-profile-rails.md

Forbidden:
- Do not edit ProfileSourceRail.tsx.
- Do not edit ProfileReaderStyleMenu.tsx.
- Do not edit PaneRailChrome.tsx.
- Do not edit T5-F / SpaceShell / editors / workspace / stored-padding files.
- No git commit, no push, no deploy, no Docker, no service/port start/stop, no subagents.

Defect 1 — lost source file count meta:
The old desktop source rail showed `meta={treeData ? `${treeData.total_files}F` : undefined}` in `ProfilePaneHeader`. Your new `PaneRailChrome` path removed that information and your report listed it as a known risk. In this repository, zero functional/UX loss is required; do not accept this as a known risk.

Fix requirement:
- Restore a visible source file count indicator when `treeData` exists.
- Keep the migration to PaneRailChrome; do not change PaneRailChrome API.
- Implement within ProfileCardReader, ideally as a compact meta row/badge near the source panel title/content and also in the mobile source disclosure header or immediately under it.
- Use the same count source: `treeData.total_files`.
- Preserve loading/error/empty behavior.
- Add/adjust tests to assert the count appears for both desktop source rail content and mobile source disclosure, or explain exactly why one is impossible. Prefer adding tests.

Defect 2 — report overclaims i18n cleanup:
Your report says old hardcoded `Outline` / `Source files` / collapse text etc. are all收编, but `ProfileReaderStyleMenu.tsx` remains read-only and still has zh/en hardcoded labels. That is acceptable under this prompt, but the report must be factual.

Fix requirement:
- Update the report so it states exactly which hardcoded strings were migrated in `ProfileCardReader` / rail / disclosure.
- Explicitly state that `ProfileReaderStyleMenu.tsx` was intentionally not edited in T5-E and still retains its existing zh/en labels.
- Remove the “source file count disappeared” risk after you restore the count.

Self-check before finishing:
- `git diff --check`
- `npx vitest run src/__tests__/codesets/profile-card-reader-rails.test.tsx`
- `npm run typecheck`
- targeted eslint for modified source/test files
- `git status --short`

Final response:
- Summarize exact files changed in this correction.
- Summarize test results.
- Do not commit/push/deploy.
