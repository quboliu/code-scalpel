Model/task: continue the same Kimi K3 session for T6-C3 only.

Read scope:
- `src/app/(dashboard)/tack/llm/page.tsx`
- `src/__tests__/tack/llm-page-permissions.test.tsx`
- `src/lib/i18n.tsx`
- six locale files: `messages/en.json`, `messages/zh.json`, `messages/zh-TW.json`, `messages/ja.json`, `messages/ko.json`, `messages/ru.json`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`

Write scope:
- Edit only:
  - `src/app/(dashboard)/tack/llm/page.tsx`
  - `src/__tests__/tack/llm-page-permissions.test.tsx`
  - `messages/en.json`
  - `messages/zh.json`
  - `messages/zh-TW.json`
  - `messages/ja.json`
  - `messages/ko.json`
  - `messages/ru.json`
  - `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6c-tack-llm-page.md`
- Do not edit commands.md; Codex will log commands.

Forbidden:
- Do not commit, push, deploy, start/stop services, touch `:3000`, use subagents, or edit main.
- Do not add Vision UI, `/agent/config/vision`, T6-D/E/F/G/H work, backend changes, new shared components, or layout/business-logic rewrites.
- Do not change provider/model API values, route keys, query keys, mutation contracts, permission locks, stale-snapshot fix, or tests unrelated to label/i18n expectations.

Task:
Finish T6-C3: collect remaining user-facing hardcoded strings in `/tack/llm` into `messages.*.json` under `tack.llm`, while keeping behavior and layout unchanged.

Important facts:
- `useI18n().t(key, vars)` supports interpolation such as `{key}`; use it for dynamic toast strings.
- The six current `tack.llm` key sets are already identical at 22 keys.
- External/technical constants that should normally remain literal:
  - provider names and model names: `DeepSeek`, `OpenAI`, `Qwen`, `MiniMax`, `GLM`, `SiliconFlow`, `BAAI/bge-m3`, `deepseek-chat`, etc.;
  - URL/default config values: `https://api.deepseek.com`, `https://api.siliconflow.com/v1`, `90s`, `runtime`;
  - CSS classes, Tailwind values, ARIA roles, query keys, mutation section identifiers.

Mechanical scan from Codex before this prompt found likely remaining user-facing strings:
- toasts and fallback errors around generation/embedding/flag/bindings/tool route saves;
- loading PageHeader description and main PageHeader description;
- status tile labels and unbound fallback;
- Generation/Embedding form titles, badges, field labels, secret placeholder;
- Agent Routing / Execution / Tool Routing titles and empty states;
- execution row labels and Enabled/Disabled values;
- humanized Go duration unit words may remain in code if you choose, but prefer message keys if it stays simple and well-tested;
- component labels (`Agent Loop`, `Planner`, `Synthesizer`, `Evaluator`, `Session Relay`) are visible page text; collect them if it does not create awkward code.

Required implementation:
1. Replace all remaining visible `zh ? '...' : '...'`, generic English literal labels, placeholders, toast/fallback strings, and empty-state strings in this page with `t('tack.llm.*')`.
2. Preserve brand names and technical constants where translation would be wrong.
3. Keep six locale key sets exactly identical and non-empty.
4. Update tests only where labels changed to use the English messages from the test mock. Keep existing coverage and add a lightweight assertion for at least one interpolated toast if natural.
5. Update the T6-C report with the T6-C3 completion note.

Self-check before final response:
- `git diff --check`
- `npm run test -- src/__tests__/tack/llm-page-permissions.test.tsx`
- `npm run test -- src/__tests__/tack`
- `npm run typecheck`
- `npm run lint -- --file 'src/app/(dashboard)/tack/llm/page.tsx' --file src/__tests__/tack/llm-page-permissions.test.tsx`
- A six-locale key-set script proving all `tack.llm` key sets are identical and every value is non-empty.
- A remaining-string scan. Report any remaining literal and why it is intentionally retained.

Stop boundary:
- Stop after T6-C3. Do not start T6-D or commit/push.
