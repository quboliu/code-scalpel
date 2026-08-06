# T4-C 融合页选择交接、部分失败与取消体验报告（Lane C）

- 分支：`feat/202607192147-kimi-uiux-lane-c-t4c-fusion-handoff`
- 起点 commit：`dc4cd77`（集成分支 `bd5dbd6d39e62053df29102b36071c188abe0b07` 之后仅含本 prompt / commands 日志的本地准备 commit）
- 范围：T4-C / P25 全项——`/paradigms/fuse` 双通道选择接收、超预算 storage 交接、源范式有界并发批量拉取与部分失败可见、融合草稿可取消、返回路径安全回落、源范式 meta 与冲突注释可访问性、控件收编、六语 `paradigms.fusion` 补齐。

## 1. 写入文件清单

| 文件 | 说明 |
| --- | --- |
| `src/modules/paradigms/fusion-navigation.ts` | 新增。融合页共享导航层：`parseFusionIds`、`buildFusionHref`、`resolveFusionSelection`、`partitionFusionSources`、`toSourceErrorMessage`、`FusionSourceError` 类型。 |
| `src/modules/paradigms/pages/fusion-page.tsx` | 重写。`ids` / `selection_key` / `from` 三参数解析；`mapWithConcurrency` 批量拉取；加载期间渲染与最终布局同构的 skeleton gate；`safeRedirect` 归一化 `from`。 |
| `src/components/paradigms/FusionParadigmCanvas.tsx` | 重写。AbortController 起草/取消/重试、防晚返回覆盖、unmount abort、`backHref`/`handoffFailed`/`sourceErrors` props、部分失败 `role="alert"` 列表、源范式卡 meta（kind 徽章 + updated 时间 + id 短码）、`Input`/`Textarea` 控件收编、冲突注释 `role="note"`、header 取消改走安全 `backHref`。 |
| `src/modules/paradigms/pages/list-page.tsx` | 修改。融合跳转改走 `buildFusionHref(Array.from(selectedIds), '/paradigms')`；storage 失败 toast 报错、不导航、不清空选择。 |
| `src/modules/paradigms/pages/space-page.tsx` | 修改。融合跳转改走 `buildFusionHref(Array.from(selectedIds), \`/paradigms/${kind}\`)`，`from` 即当前 kind 的范式空间路径。 |
| `messages/{en,zh}.json` | 修改。`paradigms.fusion` 新增 8 个 key（见 §7）。 |
| `messages/{ja,ko,ru,zh-TW}.json` | 修改。新增整个 `paradigms.fusion` 子树（既有 11 key 的翻译 + 新增 8 key），与 en/zh 叶集合完全一致；未动其它 key，未整份重排。 |
| `src/__tests__/paradigms/fusion-handoff-navigation.test.ts` | 新增。15 个用例：ids 解析、短/超预算 href、storage 失败 fail-closed、空选择拒绝、双通道解析与优先级、失效 key 可恢复、settled 拆分、六语 key 对账。 |
| `src/__tests__/paradigms/fusion-canvas-cancel.test.tsx` | 新增。12 个用例：空态/单源引导态与 backHref、handoff 失效文案、部分失败 `role="alert"`、AbortSignal 透传、drafting 锁 Save、取消无失败 toast、晚返回不覆盖、取消保留旧 draft、unmount abort、header 取消走 backHref。 |
| `src/__tests__/components/paradigm-canvases.test.tsx` | 修改。补冲突容器 `role="note"` 断言与 `isConflictLine` 回归分组（英文/中文/图标 + 反例）。 |
| `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4c-fusion-handoff.md` | 本报告。 |

`src/components/paradigms/canvas-model.ts` 未修改：现有正则 `/(?:⚠|\bconflict\b|冲突)/i` 已稳定覆盖四种应识别形态，`\b` 边界天然排除 `conflicted`/`nonconflict` 误伤，只补了回归测试。`src/__tests__/components/fusion-paradigm-canvas.test.tsx` 未修改，原有用例对新组件继续通过。未修改 package/lockfile、OpenAPI、Studio、Tack、后端、Docker、部署文件。

## 2. 两发送端 URL/handoff 构建

两处发送端统一改为：

```ts
const result = buildFusionHref(Array.from(selectedIds), from)
if (result.ok) router.push(result.href)
else if (result.error !== 'empty-selection') toast.error(t('paradigms.fusion.selectionHandoffError'))
```

- `list-page.tsx`（范式货架）：`from` 固定 `'/paradigms'`。
- `space-page.tsx`（范式空间）：`from` 为 `` `/paradigms/${kind}` ``，即 `/paradigms/codeset`、`/paradigms/document`、`/paradigms/diagram`（kind 为 `ParadigmAssetKind`；模板写法对 table 同样成立）。

`buildFusionHref`（`src/modules/paradigms/fusion-navigation.ts`）内部：

- 归一化（非空 string、trim、去重、保序）后有效 id `<2` → `{ ok: false, error: 'empty-selection' }`，不产生任何 URL 或 storage 副作用；按钮本身 `disabled={selectedIds.size < 2}`，此为防御层。
- `ids.join(',')` 经 `encodedUrlWithinBudget` 判断在预算（6000）内 → `{ ok: true, via: 'url', href: '/paradigms/fuse?ids=<comma-encoded>&from=<encoded>' }`，完全不触碰 sessionStorage。
- 超预算 → `writeSelection('fusion-ids', ids)`，href 改带 `?selection_key=<uuid>&from=...`。
- sessionStorage 不可用或 `setItem` 抛错 → `{ ok: false, error: 'storage-unavailable' }`，结果不携带 href；发送端 toast 报错，**不导航、不清空 `selectedIds`**（代码路径上无清空逻辑，可直接重试）。

## 3. fusion page 参数解析

`fusion-page.tsx` 读取三个 query 参数：

- `ids`：`parseFusionIds` 做逗号切分 + trim + 去非空 + 去重保序。
- `selection_key`：`readSelection<unknown>(key, 'fusion-ids')` 读回 storage payload；只接受 string 数组，再经同一套归一化。key 非裸 UUID、不存在、过期、kind 不匹配、payload 非数组或过滤后无可用 id——全部不抛出，落为「空 ids + `handoffFailed=true`」。
- 优先级：`ids` 参数解析出非空结果时直接采用，不再读 storage（显式 URL 比临时 storage 更可审计）。
- `from`：`safeRedirect(raw, '/paradigms')` 归一化——外链、`//host`、`/\host`、伪协议、空值一律回落 `/paradigms`；fallback 本身也走安全归一化（T4-B 修正后的契约）。
- 两个通道都不存在时返回空选择且 `handoffFailed=false`（纯空态，不算交接失败）。

解析结果以 props 传给 Canvas：`paradigms`、`sourceErrors`、`backHref`、`handoffFailed`。

## 4. 批量源范式拉取

- 拉取：`mapWithConcurrency(selection.ids, (id) => api.paradigms.get(id), 4)`——worker-pool 并发上限 4，输出顺序与输入一致，单项 reject 不短路（T4-A 基建）。不再使用 `Promise.all` 一损俱损。
- 拆分：`partitionFusionSources(ids, results)` 把 settled 结果拆为 `paradigms`（fulfilled，保序）与 `sourceErrors`（rejected，保留原 id + `toSourceErrorMessage` 收敛的安全文本：Error 取 message、string 原样、其余落空串由 UI 补通用文案）。文本一律以 React 文本节点渲染，自动转义，不渲染未转义 HTML。
- 加载门：`query.isPending` 且有待拉取 id 时渲染 `FusionSourcesSkeleton`——header 条 + 侧栏/主区双列卡片骨架，与最终布局同构，`role="status"` + `aria-label` + sr-only 文案；不再把空 Canvas 直接渲染出去造成「源范式不足」的误导闪烁。
- fulfilled `<2` → Canvas 进入可恢复引导态（EmptyState），不调用 `createFusionDraft`；`handoffFailed=true` 时引导文案切换为「圈选已失效」。
- 失败项在引导态与正常画布中都以 `role="alert"` 列出（id 等宽字体 + 错误文本），部分失败可见且不阻断成功项融合。

## 5. 融合起草取消、防晚返回覆盖、unmount abort

`FusionParadigmCanvas` 维护 `abortRef: AbortController | null` 与单调递增 `requestSeq`，模式与 T4-B `ParadigmDraftCanvas` 对齐：

- **发起**：`startDraft()`（首启与 Redraft 共用）先 `abortRef.current?.abort()` 取消上一轮，再新建 controller，`api.paradigms.createFusionDraft({ paradigm_ids }, { signal: controller.signal })`，序号 `++requestSeq.current`。
- **取消按钮**：仅 `drafting` 时渲染于草稿区标题行（ghost Button，文案 `paradigms.fusion.cancelDraft`）。点击 abort 当前请求并 `setDrafting(false)`；已有 `draft` 状态完全不动（有专项用例：redraft 后取消，标题仍是旧 draft）。
- **重试**：非 drafting 时同一位置渲染 `paradigms.fusion.redraft` 按钮，失败后可重新起草。
- **abort 静默**：then/catch 中 `controller.signal.aborted || seq !== requestSeq.current` 任一成立即直接 return——被取消/被取代的请求不写 draft、不弹失败 toast。finally 中只有最新一轮负责 `setDrafting(false)`。
- **unmount**：effect cleanup 中 `abortRef.current?.abort()`。
- **t 稳定性**：`t` 经 `tRef` 取用而不入 `useCallback` deps——部分 i18n 替身每次渲染返回新函数，直接入 deps 会让起草效应反复重启（初版实现因此自测失败，已修复，见 §9）。
- **Save**：`disabled={!draft || drafting || saving}`，drafting 或 saving 期间不可保存。
- **返回**：header 取消按钮与空态返回按钮全部 `router.push(backHref)`，不再使用 `router.back()`。

## 6. 空态、错误态、源范式 meta、冲突注释、控件收编

- **空态/引导态**：`EmptyState`（ParadigmGlyph 图标 + 标题 + 说明 + 返回按钮），说明文案按 `handoffFailed` 二选一（`handoffInvalid` / `selectAtLeastTwo`），按钮 `router.push(backHref)`。普通文档流渲染，不遮挡头底操作。
- **部分失败**：`SourceErrorList` 红底细边卡片 `role="alert"`，标题带失败计数（`sourceErrorsTitle`），逐条 `id — message`；画布正常态下渲染于 header 与主卡片之间，引导态下渲染于 EmptyState 之上。
- **源范式卡 meta**：在 origin 徽章、title、summary 之外补 `ParadigmKindBadge`（target kind）、`<time dateTime>` 的 updated 日期（`Intl.DateTimeFormat(locale, { dateStyle: 'medium' })`，非法日期回落原始字符串）、id 短码（`slice(0, 8)`，等宽字体）。全部纯文本渲染。
- **冲突注释**：容器保留 `data-testid="fusion-conflicts"` 并新增 `role="note"`。
- **控件收编**：标题改 `Input`（`@/components/ui/input`），摘要/正文/适用性改 `Textarea`（`@/components/ui/textarea`），保留 aria-label、rows、正文的等宽字体与 `resize-y` 扩展；不再手写裸 class 的 input/textarea。
- **设计语言**：沿用白底、淡色（灰 50/70）底、圆角卡片、细 ring、轻阴影，未引入新视觉体系。

## 7. 六语 `paradigms.fusion` key 对账

en/zh 原有 11 key：`title` / `sourceCount` / `sourceParadigms` / `aiDraft` / `inheritance` / `confirm` / `saved` / `draftError` / `saveError` / `selectAtLeastTwo` / `backToShelf`。本次六语统一新增 8 key：

- `backToSources`（返回来源页 CTA，替代原写死的 backToShelf 路径语义）
- `handoffInvalid`（圈选失效文案）
- `selectionHandoffError`（发送端 storage 失败 toast）
- `cancelDraft` / `redraft`（起草取消/重试）
- `loadingSources`（skeleton gate 可访问名称）
- `sourceErrorsTitle`（部分失败标题，含 `{count}`）
- `sourceLoadFailed`（无 message 失败项的通用回落文案）

ja/ko/ru/zh-TW 原本没有 `fusion` 子树，本次整棵补齐（11 既有 + 8 新增 = 19 leaf），与 en/zh 叶集合完全一致。`fusion-handoff-navigation.test.ts` 内含对账用例：读六个 locale JSON，断言 `paradigms.fusion` 叶集合与 en 完全相同且每个值都是非空字符串。六个文件均通过 `python3 json.load` 解析校验。

## 8. 测试与自检结果（Kimi 自跑，本工作区）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 定向单测 | `npm run test -- src/__tests__/paradigms/fusion-canvas-cancel.test.tsx src/__tests__/paradigms/fusion-handoff-navigation.test.ts src/__tests__/components/fusion-paradigm-canvas.test.tsx src/__tests__/components/paradigm-canvases.test.tsx` | 通过，4 files / 33 tests，Vitest 4.1.0 |
| 全量 paradigms 回归 | `npm run test -- src/__tests__/paradigms` | 通过，9 files / 87 tests（含 T4-A/T4-B 既有用例，无回归） |
| 类型检查 | `npm run typecheck`（`tsc --noEmit`） | 通过，无输出 |
| 定向 ESLint | `npx eslint <10 个改动/新增的 ts/tsx 文件>` | 通过，0 error；`list-page.tsx:65` 有 1 条**既有** `react-hooks/exhaustive-deps` warning（`items` 派生自 `shelfQuery.data`，非本次改动引入，保持最小改动未顺手重构） |
| 空白检查 | `git diff --check` | 通过 |
| messages 合法性 | `python3 json.load` × 6 | 六个 locale 文件均可解析 |

## 9. 偏差披露

- **过程偏差（实现事故，已修复）**：初版 `startDraft` 的 `useCallback` deps 含 `t`，而测试中的 i18n 替身每次渲染返回新 `t`，导致起草效应反复重启（drafting 永不结束、旧有用例超时）。已改为 `tRef` 取用 `t`、deps 仅 `[paradigms]`，复跑 33 tests 全绿。
- **过程偏差（测试环境假设，已修复）**：六语对账用例初版用 `new URL(..., import.meta.url)` 定位 messages，当前 Vitest 转换下 `import.meta.url` 为 undefined；已改为按进程 cwd 的相对路径 `messages/<locale>.json` 读取，复跑通过。
- `canvas-model.ts` 的 `isConflictLine` 正则未改动（现有规则已满足四种识别形态且 `\b` 边界可防普通单词误伤），仅新增回归测试锁定行为；`fusion-paradigm-canvas.test.tsx` 未改动，原用例对新组件继续通过。
- 除上述两点外，无 read/write scope 越界：未读取工作区外路径，写入文件全部在白名单内。

## 10. 范围声明

- **未部署**：未执行任何部署、Docker、服务启动/停止命令，未触碰 `:3000`。
- **未修改 main**：全程在 lane 分支 `feat/202607192147-kimi-uiux-lane-c-t4c-fusion-handoff` 上工作，未切回、合并、rebase、reset、push main，未执行任何 git 写操作。
- **未越权写**：未改 package/lockfile、OpenAPI、Studio、Tack、后端、Docker、部署文件；messages 仅新增/补齐 `paradigms.fusion` 子树。
