# Kimi K3 主导任务：T4-B 范式起草页选择交接与取消体验

Model/task: 你是 Kimi Code K3。本轮由你主导实现 T4-B 页面级精修；Codex 只做边界、审计和最终验收。请在当前 worktree 的新 lane 分支上完成代码、测试与报告。

## 分支与基线

- 必须在分支 `feat/202607192147-kimi-uiux-lane-c-t4b-draft-handoff` 工作。
- 起点必须是集成分支 commit `dcd478cae6ce4f293dde8b520db56e65ee924776` 或其后续本地 prompt commit。
- 不得切回、合并、rebase、reset、push main。
- 不要执行部署、Docker、服务启动/停止；不要触碰 `:3000`。
- 不要使用 subagent。

## 目标

实现 T4-B / P24 全项：让 `/paradigms/draft` 从 codesets、diagram sets、doc collections 三个发送端可靠接收选择，解决超长 URL、空选择死锁、起草取消、返回路径和移动源资产栏问题。

依赖 T4-A 已合入：

- `src/modules/paradigms/selection-handoff.ts`
  - `writeSelection('draft-assets', assets)`
  - `readSelection(selectionKey, 'draft-assets')`
  - `encodedUrlWithinBudget(value)`
- `src/lib/api/domains/paradigms.ts`
  - `createDraft(data, { signal })`

## Read scope

只读取以下文件/目录：

- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/prompt-27-lane-c-t4b-draft-handoff-page.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4a-paradigm-handoff.md`
- `src/components/paradigms/ParadigmDraftCanvas.tsx`
- `src/components/paradigms/canvas-model.ts`
- `src/components/paradigms/ParadigmKindBadge.tsx`
- `src/modules/paradigms/pages/draft-page.tsx`
- `src/modules/paradigms/selection-handoff.ts`
- `src/lib/api/domains/paradigms.ts`
- `src/lib/safeRedirect.ts`
- `src/components/ui/button.tsx`
- `src/components/ui/input.tsx`
- `src/components/ui/textarea.tsx`
- `src/components/hf/EmptyState.tsx`
- `src/components/hf/ErrorState.tsx`
- `src/app/(dashboard)/codesets/page.tsx`
- `src/modules/diagram-sets/pages/list-page.tsx`
- `src/app/(dashboard)/doc-collections/page.tsx`
- `src/__tests__/paradigms/selection-handoff.test.ts`
- `src/__tests__/**/*.test.tsx`（只读测试惯例，尽量用 `rg`/定向读取，避免全量展开无关文件）
- `messages/{en,zh,ja,ko,ru,zh-TW}.json`（只读/只改 `paradigms.canvas` 或你新增的 `paradigms.draftHandoff` 子树）

禁止读取工作区外路径，例如 `~/.kimi-code/**`。

## Write scope

只允许写以下文件：

- `src/components/paradigms/ParadigmDraftCanvas.tsx`
- `src/modules/paradigms/pages/draft-page.tsx`
- `src/app/(dashboard)/codesets/page.tsx`
- `src/modules/diagram-sets/pages/list-page.tsx`
- `src/app/(dashboard)/doc-collections/page.tsx`
- 可选新增：`src/modules/paradigms/draft-navigation.ts`（如果你用于统一三发送端 URL/handoff 构建）
- 可选修改：`src/lib/safeRedirect.ts`（仅当需要给 `safeRedirect` 增加向后兼容的 fallback 参数；不得削弱原安全规则）
- 测试：
  - `src/__tests__/paradigms/draft-canvas-cancel.test.tsx`
  - 可选新增 `src/__tests__/paradigms/draft-handoff-navigation.test.ts`
  - 可选新增/修改 `src/__tests__/safe-redirect.test.ts`（仅当改 `safeRedirect.ts`）
- `messages/{en,zh,ja,ko,ru,zh-TW}.json`（仅新增/修改 T4-B 需要的非空文案 key，不整份重排）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4b-draft-handoff.md`

不要修改 package/lockfile、OpenAPI、Studio、Tack、T4-C 融合页、后端、Docker、部署文件。

## 必须实现的行为

### 1. 空 assets 引导态

- `/paradigms/draft` 如果没有有效 assets，不得进入永久 `drafting=true`。
- 画布应显示可恢复的引导/空态，说明需要先从资产列表选择至少 1 个资产。
- 必须有返回按钮，返回安全 `from` 路径；没有合法 `from` 时回落 `/paradigms`。
- 不得调用 `api.paradigms.createDraft`。

### 2. `?assets=` 与 `?selection_key=` 双通道

- 保持旧 `?assets=<encoded JSON>` 可读，URL 向后兼容。
- 新增 `?selection_key=<uuid>`：用 `readSelection<CanvasAssetReference[]>(key, 'draft-assets')` 读取。
- selection key 无效、过期、kind 不匹配、payload 不是有效 assets 时，进入可恢复错误/空态，不崩溃、不死锁、不枚举 sessionStorage。
- 如果同时存在 `assets` 和 `selection_key`，优先使用 `assets`（显式 URL 比临时 storage 更可审计）。

### 3. 三发送端超预算 handoff

三处发送端都要统一：

- `src/app/(dashboard)/codesets/page.tsx`
- `src/modules/diagram-sets/pages/list-page.tsx`
- `src/app/(dashboard)/doc-collections/page.tsx`

点击“提取范式”时：

- 构建 `CanvasAssetReference[]`。
- 如果 `assets` JSON 编码后仍在 `ENCODED_URL_BUDGET` 内，导航到 `/paradigms/draft?assets=...&from=<当前页>`。
- 如果超预算，调用 `writeSelection('draft-assets', assets)`，导航到 `/paradigms/draft?selection_key=<uuid>&from=<当前页>`。
- 如果 sessionStorage 不可用或写入失败，给用户错误反馈，不导航，不清掉已选择项。
- `from` 固定为发送端实际页：`/codesets`、`/diagram-sets`、`/doc-collections`。

强烈建议新增 `src/modules/paradigms/draft-navigation.ts`，集中实现 `buildDraftHref` / `navigateToDraftFromSelection` 一类 helper，避免三页复制 URL 预算逻辑。

### 4. 起草可取消与不会污染 draft

- `ParadigmDraftCanvas` 的初次起草和 “Redraft” 都必须通过 `AbortController` 把 `signal` 传给 `api.paradigms.createDraft(data, { signal })`。
- 当正在起草时，提供可点击的取消按钮；点击后 abort 当前请求，`drafting` 结束，已有 draft 不被清空。
- 如果 abort 后旧 Promise reject，不显示普通失败 toast，不覆盖后续较新的 draft。
- 如果用户连续 redraft，必须取消上一轮或防止上一轮晚返回覆盖新结果。
- unmount 时 abort 当前请求。
- `Save` 在 drafting 期间保持 disabled。

### 5. 控件收编与可访问性

- 标题、摘要、正文、适用性四个编辑控件使用 `src/components/ui/Input.tsx` / `Textarea.tsx` 风格组件（实际路径为小写文件名导出 `Input`/`Textarea`），不要继续手写裸 class 的 input/textarea。
- source assets aside 在移动端可折叠，toggle 具备 `aria-expanded` / `aria-controls`，桌面端保持侧栏常显。
- 长内容、错误、空态不应遮挡底部固定选择条。

### 6. `from` 安全回落

- draft page 读取 `from` query，并通过 `safeRedirect` 规则归一化。
- 不合法 `from`（外链、协议、空值等）回落 `/paradigms`。
- 如果你修改 `safeRedirect`，只能增加可选 fallback 参数，必须保持原默认行为 `/codesets` 和所有安全拦截不变。

## 测试要求

至少覆盖：

1. 空 assets：不调用 `createDraft`，显示引导态，返回 CTA 使用 `/paradigms` 或合法 `from`。
2. 旧 `?assets=` 解析仍可生成 assets。
3. `?selection_key=` 可读回 storage payload；无效 key 不崩溃并显示可恢复状态。
4. 三发送端/共享 helper：短 payload 走 `assets=`，超预算走 `selection_key=`，写 storage 失败不导航。
5. `createDraft` 收到 `AbortSignal`；取消按钮会 abort 且不显示普通失败 toast。
6. 连续 redraft 或 abort 后晚返回不得覆盖较新的 draft。
7. 如果改 `safeRedirect`，补测默认 `/codesets` 不变、fallback `/paradigms` 生效、外链/伪协议仍被拒绝。

可运行命令：

- `npm run test -- src/__tests__/paradigms/draft-canvas-cancel.test.tsx src/__tests__/paradigms/draft-handoff-navigation.test.ts src/__tests__/safe-redirect.test.ts`
- `npm run typecheck`
- `npx eslint <你改动的 ts/tsx 文件>`
- `git diff --check`

如果可选测试文件未创建，请不要把不存在文件传给 npm test；按实际新增测试文件调整命令。

## 报告要求

写 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4b-draft-handoff.md`，必须包含：

- 写入文件清单。
- 三发送端实际如何构建 URL/handoff。
- draft page 如何解析 `assets` / `selection_key` / `from`。
- 起草取消、防晚返回覆盖、unmount abort 的实现说明。
- 空态、错误态、移动 aside、控件收编说明。
- 自跑测试/typecheck/ESLint/diff-check 结果。
- 明确声明未实施 T4-C 融合页、未部署、未触碰 `:3000`。

## 自检

完成前执行：

- `git status --short`
- `rg -n "TODO|TBD|PLACEHOLDER|待补|同上|后续再说" agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4b-draft-handoff.md src/components/paradigms/ParadigmDraftCanvas.tsx src/modules/paradigms/pages/draft-page.tsx src/modules/paradigms/draft-navigation.ts src/__tests__/paradigms || true`
- `git diff --check`

终端总结请给：

- session id
- 改了哪些文件
- 跑了哪些命令与结果
- 是否有偏差
- 是否仍需 Codex 补测试或纠偏
