Model/task: continue the same Kimi K3 session for T6-C2 correction only.

Read scope:
- `src/app/(dashboard)/tack/llm/page.tsx`
- `src/__tests__/tack/llm-page-permissions.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`
- six locale files only if you truly need message keys; avoid locale edits unless required.

Write scope:
- Edit only:
  - `src/app/(dashboard)/tack/llm/page.tsx`
  - `src/__tests__/tack/llm-page-permissions.test.tsx`
  - `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`
- Do not edit commands.md; Codex will log commands.

Forbidden:
- Do not commit, push, deploy, start/stop services, touch `:3000`, use subagents, or edit main.
- Do not add Vision UI, `/agent/config/vision`, T6-D/E/F/G/H work, backend changes, or new shared components.
- Do not do the large T6-C3 inline i18n sweep in this prompt.

Problem to fix:
Codex audit found a stale snapshot regression risk in the current T6-C2 dirty/reset implementation:
- `useEffect(() => { if (!genDirty) setGenDraft({ ...generation, api_key: '' }) }, [generation, genDirty])`
- `onSuccess` calls `invalidateConfig()`, then `setGenDirty(false)`, then clears `api_key`.
- Because the effect depends on `genDirty`, changing dirty from true to false can immediately reset the visible draft from the old `generation` query snapshot before the invalidated refetch returns.
- Same pattern exists for embedding.

Required implementation:
1. Prevent save-success from visibly reverting edited fields to a stale pre-save snapshot.
2. A clean solution is to make server snapshot hydration run on actual server snapshot changes, not merely on `dirty` becoming false. Use refs or an equivalent robust mechanism if needed.
3. Preserve existing behavior:
   - dirty local draft survives unrelated config refetch;
   - Reset restores the latest server snapshot and clears API key;
   - successful generation/embedding save clears API key and leaves Save disabled;
   - when the invalidated config query eventually returns a newer server snapshot, the non-dirty draft hydrates to that new server snapshot;
   - 403 section locks still work exactly as before.
4. Add focused regression tests. Minimum:
   - generation save success keeps the edited Model visible immediately after mutation success while refetch is pending/stale, clears API key, disables Save, and does not reset to old `gpt-4o`;
   - embedding save success has the same protection for Model or Dimensions.
5. Update the T6-C report with a new correction-loop note. Be factually conservative.

Self-check before final response:
- `git diff --check`
- `npm run test -- src/__tests__/tack/llm-page-permissions.test.tsx`
- `npm run test -- src/__tests__/tack`
- `npm run typecheck`
- `npm run lint -- --file 'src/app/(dashboard)/tack/llm/page.tsx' --file src/__tests__/tack/llm-page-permissions.test.tsx`
- Summarize exact files changed, tests run, and whether any command failed.

Stop boundary:
- Stop after this correction. Do not begin T6-C3.
