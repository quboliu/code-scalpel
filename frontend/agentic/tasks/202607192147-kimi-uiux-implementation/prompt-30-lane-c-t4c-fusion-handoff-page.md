# Kimi K3 主导任务：T4-C 融合页选择交接、部分失败与取消体验

Model/task: 你是 Kimi Code K3。本轮由你主导实现 T4-C 页面级精修；Codex 只做边界、审计和最终验收。请在当前 worktree 的新 lane 分支上完成代码、测试与报告，不要只输出设计。

## 工作目录、分支与基线

工作目录：
`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`

必须在分支：
`feat/202607192147-kimi-uiux-lane-c-t4c-fusion-handoff`

起点必须是集成分支 commit `bd5dbd6d39e62053df29102b36071c188abe0b07` 或其后续只包含本 prompt / commands 日志的本地准备 commit。

禁止：

- 不得切回、合并、rebase、reset、push main。
- 不要执行部署、Docker、服务启动/停止；不要触碰 `:3000`。
- 不要使用 subagent。
- 不要修改 package/lockfile、OpenAPI、Studio、Tack、后端、Docker、部署文件。

## 目标

实现 T4-C / P25 全项：让 `/paradigms/fuse` 从范式货架与范式空间可靠接收选择，解决超长 URL、源范式批量拉取一损俱损、部分失败可见、融合草稿可取消、返回路径安全回落、源范式 meta 与冲突注释可访问性。

依赖已合入：

- `src/modules/paradigms/selection-handoff.ts`
  - `writeSelection('fusion-ids', ids)`
  - `readSelection(selectionKey, 'fusion-ids')`
  - `encodedUrlWithinBudget(value)`
- `src/modules/paradigms/map-with-concurrency.ts`
  - `mapWithConcurrency(ids, mapper, 4)`，单项失败返回 rejected，不短路。
- `src/lib/api/domains/paradigms.ts`
  - `createFusionDraft(data, { signal })`
- `src/lib/safeRedirect.ts`
  - `safeRedirect(raw, fallback)`；fallback 本身也会被安全归一化。

## Read scope

只读取以下文件/目录：

- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 中 T4-C / P25 相关段落。
- `agentic/tasks/202607192147-kimi-uiux-implementation/prompt-30-lane-c-t4c-fusion-handoff-page.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4a-paradigm-handoff.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4b-draft-handoff.md`
- `src/modules/paradigms/pages/fusion-page.tsx`
- `src/components/paradigms/FusionParadigmCanvas.tsx`
- `src/components/paradigms/canvas-model.ts`
- `src/modules/paradigms/pages/list-page.tsx`
- `src/modules/paradigms/pages/space-page.tsx`
- `src/modules/paradigms/selection-handoff.ts`
- `src/modules/paradigms/map-with-concurrency.ts`
- `src/lib/safeRedirect.ts`
- `src/lib/api/domains/paradigms.ts`
- `src/lib/api/types/paradigms.ts`
- `src/components/ui/button.tsx`
- `src/components/ui/input.tsx`
- `src/components/ui/textarea.tsx`
- `src/components/hf/EmptyState.tsx`
- `src/components/hf/ErrorState.tsx`
- `src/components/paradigms/ParadigmOriginBadge.tsx`
- `src/components/paradigms/ParadigmKindBadge.tsx`
- 既有测试惯例：
  - `src/__tests__/components/fusion-paradigm-canvas.test.tsx`
  - `src/__tests__/components/paradigm-canvases.test.tsx`
  - `src/__tests__/paradigms/draft-canvas-cancel.test.tsx`
  - `src/__tests__/paradigms/draft-handoff-navigation.test.ts`
  - `src/__tests__/paradigms/selection-handoff.test.ts`
- `messages/{en,zh,ja,ko,ru,zh-TW}.json`

禁止读取工作区外路径，例如 `~/.kimi-code/**`。不要为了找 session id 去读 Kimi 私有目录；session id 以终端输出为准。

## Write scope

只允许写以下文件：

- `src/modules/paradigms/pages/fusion-page.tsx`
- `src/components/paradigms/FusionParadigmCanvas.tsx`
- `src/modules/paradigms/pages/list-page.tsx`
- `src/modules/paradigms/pages/space-page.tsx`
- 可选新增：`src/modules/paradigms/fusion-navigation.ts`（推荐，用于统一 build/resolve fusion href 与 selection_key）
- 可选修改：`src/components/paradigms/canvas-model.ts`（仅用于 `isConflictLine` 精准化或导出测试需要；不得改保存语义）
- 测试：
  - 新增 `src/__tests__/paradigms/fusion-canvas-cancel.test.tsx`
  - 可选新增 `src/__tests__/paradigms/fusion-handoff-navigation.test.ts`
  - 可选修改 `src/__tests__/components/fusion-paradigm-canvas.test.tsx`
  - 可选修改 `src/__tests__/components/paradigm-canvases.test.tsx`
- `messages/{en,zh,ja,ko,ru,zh-TW}.json`（只新增/修改 T4-C 需要的 `paradigms.fusion` 非空文案 key；不要整份重排）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4c-fusion-handoff.md`

不要改任何白名单外文件。

## 当前源码事实

- `fusion-page.tsx` 目前只解析 `?ids=`，用 `Promise.all(ids.map(api.paradigms.get))`，任一源范式失败会导致整页没有可用源。
- `fusion-page.tsx` 目前不读 `?selection_key=`，不读 `from`，不区分 invalid handoff。
- `FusionParadigmCanvas.tsx` 目前少于 2 个源范式时只 `router.push('/paradigms')`；取消按钮使用 `router.back()`，不走安全 `from`。
- `FusionParadigmCanvas.tsx` 的融合草稿请求只用 `active` boolean 防 unmount setState，没有 `AbortController`，用户也不能取消在飞请求。
- `ConflictAnnotations` 目前没有 `role="note"`。
- 两个发送端：
  - `src/modules/paradigms/pages/list-page.tsx`
  - `src/modules/paradigms/pages/space-page.tsx`
  目前都只导航到 `/paradigms/fuse?ids=...`，没有超预算 handoff，也没有 `from`。
- `messages/en.json` 与 `messages/zh.json` 已有 `paradigms.fusion`；`ja/ko/ru/zh-TW` 目前缺这个子树。若新增融合页文案，请补齐六语同构 key，保证 `paradigms.fusion` 在六个 locale 中都有同一组 leaf。

## 必须实现的行为

### 1. 融合页选择解析：`?ids=` 与 `?selection_key=`

推荐新增 `src/modules/paradigms/fusion-navigation.ts`：

- `parseFusionIds(value: string | null): string[]`
  - 从逗号分隔 `ids` 中取非空 string，去重，保持顺序。
- `buildFusionHref(ids: string[], from: string): { ok: true; href: string; via: 'url' | 'selection-key' } | { ok: false; error: 'empty-selection' | 'storage-unavailable' }`
  - `<2` 个有效 id 返回 `empty-selection`。
  - 短 payload 走 `/paradigms/fuse?ids=<comma-encoded>&from=<from>`。
  - 超预算调用 `writeSelection('fusion-ids', ids)`，走 `/paradigms/fuse?selection_key=<uuid>&from=<from>`。
  - storage 写入失败返回 `storage-unavailable`，调用方不得导航、不得清空选择。
- `resolveFusionSelection({ ids, selectionKey })`
  - `ids` 参数优先于 `selection_key`。
  - `selection_key` 必须用 `readSelection<unknown>(key, 'fusion-ids')`。
  - payload 只接受 string array；过滤非空 string、去重。
  - selection_key 存在但无效、过期、kind 不符、payload 非法时返回 `handoffFailed: true`。
  - 没有任何通道时 `handoffFailed: false`。

### 2. 两发送端超预算 handoff

在以下两处统一改造融合跳转：

- `src/modules/paradigms/pages/list-page.tsx`，`from='/paradigms'`
- `src/modules/paradigms/pages/space-page.tsx`，`from` 必须是当前 kind 的范式空间路径：`/paradigms/codeset`、`/paradigms/document`、`/paradigms/diagram`、`/paradigms/table`

点击“融合选中”时：

- 使用 `buildFusionHref(Array.from(selectedIds), from)`。
- 成功才 `router.push(result.href)`。
- storage 写入失败时显示 `toast.error(t('paradigms.fusion.selectionHandoffError'))`，不导航，不清空选择。
- 空选择理论上按钮 disabled，但 helper 仍要 fail-closed。

### 3. 融合页源范式批量拉取与部分失败

`fusion-page.tsx` 必须：

- 读取 `ids` / `selection_key` / `from`。
- `backHref = safeRedirect(searchParams.get('from'), '/paradigms')`。
- 使用 `mapWithConcurrency(ids, (id) => api.paradigms.get(id), 4)`，不得使用 `Promise.all` 一损俱损。
- loading 时显示与最终布局同构的轻量 skeleton gate；不要直接渲染空 canvas 造成误导。
- fulfilled 源范式传给 Canvas。
- rejected 源范式保留原 id 与错误信息，在页面上以 `role="alert"` 列出。
- 如果最终 fulfilled 少于 2 个，进入可恢复引导态，不调用 `createFusionDraft`。
- selection_key 无效时也应显示可恢复错误/引导文案。

### 4. FusionParadigmCanvas 起草可取消、防晚返回覆盖、from 回落

`FusionParadigmCanvas` 接口应支持：

- `paradigms: Paradigm[]`
- `backHref?: string`，默认 `/paradigms`，由调用方已安全归一化。
- `handoffFailed?: boolean`
- 可选 `sourceErrors?: Array<{ id: string; message: string }>` 或等价结构，用于展示部分失败。

行为：

- 少于 2 个有效源范式时显示 EmptyState/可恢复引导态，说明至少需要两个源范式；按钮 `router.push(backHref)`。
- 如果 `handoffFailed` 为真，文案应明确“这次圈选已失效或无法恢复，请返回来源页重新圈选”一类意思。
- 起草 `api.paradigms.createFusionDraft({ paradigm_ids }, { signal })` 必须传 `AbortSignal`。
- drafting 时显示可点击取消按钮；取消后 abort 当前请求，drafting 结束，已有 draft 不被清空。
- abort 或已被更新请求取代时，不显示普通失败 toast。
- 如果用户连续重新融合/重试起草，上一轮晚返回不得覆盖新结果。
- unmount 时 abort 当前请求。
- Save 在 drafting 或 saving 期间 disabled。
- 不要用 `router.back()` 作为取消/返回；全部走安全 `backHref`。

### 5. UI/UX 与可访问性

- 保持当前基础设计语言：白底、淡色 radial、圆角卡片、细 ring、轻阴影。
- 标题、摘要、正文、适用性四个编辑控件改用 `Input` / `Textarea`，不要继续手写裸 class 的 input/textarea。
- 源范式卡片除了 origin/title/summary，还要补充 meta：至少显示 target kind 与 updated 时间；可包含 source id 短码。不要渲染未转义 HTML。
- 部分失败源范式列表 `role="alert"`，能看到失败 id 与安全错误文本。
- 冲突注释容器或每条冲突必须有 `role="note"`，继续保留 `data-testid="fusion-conflicts"`。
- 长内容、错误、空态不应遮挡底部/头部操作。

### 6. `isConflictLine` 回归

`isConflictLine` 至少要稳定识别：

- `⚠ 冲突：...`
- `- conflict: ...`
- `> Conflict ...`
- 中文“冲突”

并避免把普通单词误伤为冲突；如果你改正则，请补测试说明。

## 测试要求

至少覆盖：

1. `buildFusionHref` 短 payload 走 `ids=`，带 `from`，不写 storage。
2. `buildFusionHref` 超预算走 `selection_key`，storage payload kind 为 `fusion-ids` 且可读回。
3. `buildFusionHref` storage 失败返回错误、不携带 href。
4. `resolveFusionSelection` 支持 `ids`、支持 `selection_key`、`ids` 优先于 `selection_key`、invalid key 返回 `handoffFailed: true`。
5. `fusion-page.tsx` 或可测 helper：批量拉取使用 settled 语义，单个 get 失败不丢弃成功项，失败项可被渲染为 `role="alert"`。
6. `FusionParadigmCanvas` 给 `createFusionDraft` 传 `AbortSignal`。
7. 取消按钮会 abort 且不显示普通失败 toast。
8. 连续请求或 abort 后晚返回不得覆盖较新的 draft。
9. 少于 2 个源范式不调用 `createFusionDraft`，显示可恢复引导态，返回按钮用 `backHref`。
10. `ConflictAnnotations` 渲染 `role="note"`，`isConflictLine` 回归覆盖英文/中文/图标。
11. 六语 `paradigms.fusion` key 集合一致且新增 key 非空。

可运行命令：

- `npm run test -- src/__tests__/paradigms/fusion-canvas-cancel.test.tsx src/__tests__/paradigms/fusion-handoff-navigation.test.ts src/__tests__/components/fusion-paradigm-canvas.test.tsx src/__tests__/components/paradigm-canvases.test.tsx`
- `npm run typecheck`
- `npx eslint src/modules/paradigms/pages/fusion-page.tsx src/components/paradigms/FusionParadigmCanvas.tsx src/modules/paradigms/pages/list-page.tsx src/modules/paradigms/pages/space-page.tsx src/modules/paradigms/fusion-navigation.ts src/components/paradigms/canvas-model.ts src/__tests__/paradigms/fusion-canvas-cancel.test.tsx src/__tests__/paradigms/fusion-handoff-navigation.test.ts src/__tests__/components/fusion-paradigm-canvas.test.tsx src/__tests__/components/paradigm-canvases.test.tsx`
- `git diff --check`

如果某个可选测试文件或 helper 没有创建，请不要把不存在文件传给命令；按实际新增文件调整命令。

## 报告要求

写 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4c-fusion-handoff.md`，华文，必须包含：

- 写入文件清单。
- 两发送端实际如何构建 URL/handoff/from。
- fusion page 如何解析 `ids` / `selection_key` / `from`。
- 批量源范式拉取如何做到有界并发、保留成功项、列出失败项。
- 融合起草取消、防晚返回覆盖、unmount abort 的实现说明。
- 空态、错误态、源范式 meta、冲突注释 `role="note"`、控件收编说明。
- 六语 `paradigms.fusion` key 对账说明。
- 自跑测试/typecheck/ESLint/diff-check 结果。
- 明确声明未部署、未触碰 `:3000`、未修改 main。
- 如果有任何读写范围偏差、失败命令、修复过程，必须如实披露。

## 自检

完成前执行：

- `git status --short`
- `rg -n "TODO|TBD|PLACEHOLDER|待补|同上|后续再说" agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4c-fusion-handoff.md src/modules/paradigms/pages/fusion-page.tsx src/components/paradigms/FusionParadigmCanvas.tsx src/modules/paradigms/pages/list-page.tsx src/modules/paradigms/pages/space-page.tsx src/modules/paradigms/fusion-navigation.ts src/components/paradigms/canvas-model.ts src/__tests__/paradigms src/__tests__/components/fusion-paradigm-canvas.test.tsx src/__tests__/components/paradigm-canvases.test.tsx || true`
- `git diff --check`

终端总结请给：

- session id
- 改了哪些文件
- 跑了哪些命令与结果
- 是否有偏差
- 是否仍需 Codex 补测试或纠偏
