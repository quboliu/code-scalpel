# T5-F correction：补齐 Space 旧壳孤儿文件清理

Model/task: continue the same Kimi K3 session for T5-F Space dead-code cleanup. You already completed the first T5-F pass. Codex audit found that the first pass was directionally correct but too conservative.

## Repository and branch

Worktree:

`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`

Required branch:

`feat/202607192147-kimi-uiux-lane-c-t5f-space-dead-code`

Before editing, verify you are on that branch. Do not switch to `main`.

## Read scope

Read only these paths as needed:

- `src/app/(dashboard)/codesets/[id]/space/**`
- `src/components/studio/CanvasPane.tsx`
- `src/__tests__/space/**`
- `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`
- `src/lib/api/types/space.ts`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5f-space-dead-code.md`

You may run `rg` over `src` for exact symbol/import reference checks.

## Write scope

You may only:

1. Delete these confirmed old SpaceShell-chain orphan files, if your current reference scan still proves they have no active consumers outside their own old chain:
   - `src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-tabs.ts`
   - `src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts`
   - `src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-tree.ts`
   - `src/app/(dashboard)/codesets/[id]/space/_components/outline/space-outline.tsx`
   - `src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceSidebar.tsx`
   - `src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceTree.tsx`
   - `src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceTreeNode.tsx`
   - `src/app/(dashboard)/codesets/[id]/space/_lib/path.ts`
2. Make comment-only corrections in already touched files if needed:
   - `src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`
   - `src/lib/api/types/space.ts`
   - `src/app/(dashboard)/codesets/[id]/space/_lib/file-kind.ts`
   - `src/app/(dashboard)/codesets/[id]/layout.tsx`
   - `src/app/(dashboard)/codesets/[id]/space/page.tsx`
3. Update the report:
   - `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5f-space-dead-code.md`

If any listed file still has a real active consumer outside the old deleted SpaceShell/sidebar/workspace hook chain, do not delete that file. State the exact consumer in the report.

## Explicitly forbidden

- Do not edit or delete `src/app/(dashboard)/codesets/[id]/space/_components/editors/**`, except comment-only fixes in `MarkdownEditor.tsx`.
- Do not edit or delete `src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-collab.ts`; it is still used by kept editor typing.
- Do not edit or delete `src/app/(dashboard)/codesets/[id]/space/_components/states/space-states.tsx`; it is still used by kept `DiagramEditor`.
- Do not edit or delete `_lib/csv.ts`, `_lib/csv-state.ts`, `_lib/diagram-adapter.ts`, `_lib/file-kind.ts` except comment-only in `file-kind.ts`, `_lib/markdown.ts`, `_lib/markdown-components.tsx`.
- Do not edit `src/components/studio/CanvasPane.tsx`.
- Do not edit tests unless a pure import-path consequence is strictly necessary. Expected: no test edits.
- Do not commit, push, deploy, start/stop services, touch port `:3000`, touch Docker, change dependencies, or use subagents/delegation.

## Source facts from Codex audit

Codex audit found this current shape:

- `CanvasPane.tsx` still imports kept editor components:
  - `space/_components/editors/CsvEditor`
  - `space/_components/editors/ImageViewer`
- Space tests still import kept editor components:
  - `MarkdownEditor`
  - `CsvGrid`
- Therefore `editors/**`, editor dependencies, and tests must remain intact.
- `use-space-collab.ts` remains needed by kept `MarkdownEditor` typing.
- `space-states.tsx` remains needed by kept `DiagramEditor`.
- `_lib/file-kind.ts` remains needed by kept `diagram-adapter.ts`.
- `_lib/path.ts` appears only used by the orphan hooks/sidebar chain. Recheck and delete it only if that remains true after deleting the chain.

## Required self-checks

Run and report:

1. `git status --short --branch`
2. Exact `rg` scans proving the deleted symbols/files have no remaining references:
   - `SpaceShell|SpaceEditorHost|EditorPaddingControl|useStoredPadding|useStoredEditorPaddingX|SPACE_EDITOR_PADDING_X_DEFAULT`
   - `useSpaceTabs|useSpaceFile|useSpaceTree|SpaceOutline|SpaceSidebar`
   - imports or references to `_lib/path`
3. Exact `rg` scans proving protected live editor paths still have references:
   - `CsvEditor`
   - `ImageViewer`
   - `MarkdownEditor`
   - `useSpaceCollab`
   - `space-states`
4. `git diff --check`
5. `npm run test -- src/__tests__/space/markdown-live-render.test.tsx src/__tests__/space/csv-grid-interaction.test.tsx src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`
6. `npm run typecheck`
7. `npm run check`
8. `npm run build`

## Report update requirements

Update `reports/lane-c-t5f-space-dead-code.md` so it no longer says `use-space-tabs.ts` is intentionally kept as an orphan if you delete it in this correction.

The report must include:

- final deleted-file list;
- final kept-live-file list with exact active consumers;
- exact command results;
- no overclaim about files you did not inspect;
- no TODO / TBD / PLACEHOLDER / “后续再说”.

Stop after the correction and self-checks. Do not begin any next T5 batch.
