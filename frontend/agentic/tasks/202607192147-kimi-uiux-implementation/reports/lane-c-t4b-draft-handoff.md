# T4-B 范式起草页选择交接与取消体验报告（Lane C）

- 分支：`feat/202607192147-kimi-uiux-lane-c-t4b-draft-handoff`
- 起点 commit：`5e428ba`（集成分支 `dcd478cae6ce4f293dde8b520db56e65ee924776` 之后的本地 prompt commit）
- 范围：T4-B / P24 全项——`/paradigms/draft` 双通道选择接收、空选择引导态、起草可取消、三发送端超预算 handoff、`from` 安全回落、移动源资产栏与控件收编。T4-C 融合页不在本报告范围内。

## 1. 写入文件清单

| 文件 | 说明 |
| --- | --- |
| `src/modules/paradigms/draft-navigation.ts` | 新增。三发送端共享的 URL/handoff 构建与 draft 页选择解析：`buildDraftHref`、`resolveDraftSelection`、`parseCanvasAssets`、`filterCanvasAssets`、`isCanvasAssetReference`。 |
| `src/modules/paradigms/pages/draft-page.tsx` | 重写。`assets` / `selection_key` / `from` 三参数解析，委托 `resolveDraftSelection` 与 `safeRedirect`；保留 `parseCanvasAssets` 旧导出。 |
| `src/components/paradigms/ParadigmDraftCanvas.tsx` | 重写。AbortController 起草/取消、空 assets 引导态、Input/Textarea 控件收编、移动端可折叠 aside、header 取消改为安全 `from` 导航。 |
| `src/app/(dashboard)/codesets/page.tsx` | 修改。「提取范式」改走 `buildDraftHref`；storage 失败 toast 报错不导航；选择条可见时主区加 `pb-28` 防遮挡。 |
| `src/modules/diagram-sets/pages/list-page.tsx` | 修改。「提取范式」改走 `buildDraftHref`（`from=/diagram-sets`）；storage 失败 toast 报错不导航；选择条可见时主区加 `pb-28` 防遮挡。 |
| `src/app/(dashboard)/doc-collections/page.tsx` | 修改。「提取范式」改走 `buildDraftHref`（`from=/doc-collections`）；storage 失败 toast 报错不导航；选择条可见时滚动区加 `pb-28` 防遮挡。 |
| `src/lib/safeRedirect.ts` | 修改。新增可选第二参数 `fallback`，默认 `DEFAULT_REDIRECT`（`/codesets`）不变；所有安全拦截规则原样保留，仅回落值可定制。 |
| `messages/{en,zh,ja,ko,ru,zh-TW}.json` | 修改。`paradigms.canvas` 子树新增 6 个 key：`emptyTitle` / `emptyDescription` / `handoffInvalid` / `backToSources` / `cancelDraft` / `selectionHandoffError`。ja/ko/ru/zh-TW 原本无 `canvas` 子树，本次只新增该子树，未动其它 key，未整份重排。 |
| `src/__tests__/paradigms/draft-handoff-navigation.test.ts` | 新增。15 个用例：预算内走 `assets=`、超预算走 `selection_key=`、storage 写失败不导航、空选择拒绝、双通道解析与优先级、失效 key 可恢复。 |
| `src/__tests__/paradigms/draft-canvas-cancel.test.tsx` | 新增。10 个用例：空态不死锁/不调 createDraft/返回 CTA、AbortSignal 透传、取消无失败 toast、晚返回不覆盖、unmount abort、aside aria 属性。 |
| `src/__tests__/safe-redirect.test.ts` | 新增。21 个用例：默认 `/codesets` 不变、自定义 fallback 生效、外链/协议相对/反斜杠/伪协议在两种 fallback 下均被拒绝。 |
| `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4b-draft-handoff.md` | 本报告。 |

未修改 package/lockfile、OpenAPI、Studio、Tack、T4-C 融合页、后端、Docker、部署文件。

## 2. 三发送端 URL/handoff 构建

三处发送端（codesets、diagram-sets、doc-collections）各自把已选项映射为 `CanvasAssetReference[]`（`asset_kind` 分别为 `codeset` / `diagram` / `document`，description 取值逻辑保持原样），然后统一调用：

```ts
const result = buildDraftHref(assets, '<发送端页路径>')
if (result.ok) router.push(result.href)
else if (result.error !== 'empty-selection') toast.error(t('paradigms.canvas.selectionHandoffError'))
```

`buildDraftHref`（`src/modules/paradigms/draft-navigation.ts`）内部：

- 空选择 → `{ ok: false, error: 'empty-selection' }`，不产生任何 URL 或 storage 写入（选择条只在 `selectedIds.size > 0` 时渲染，此为防御层）。
- `JSON.stringify(assets)` 经 `encodedUrlWithinBudget` 判断在 `ENCODED_URL_BUDGET`（6000）内 → `{ ok: true, via: 'url', href: '/paradigms/draft?assets=<encoded>&from=<encoded>' }`，完全不触碰 sessionStorage。
- 超预算 → `writeSelection('draft-assets', assets)` 写 sessionStorage，href 改带 `?selection_key=<uuid>&from=...`。
- sessionStorage 不可用或 `setItem` 抛错 → `{ ok: false, error: 'storage-unavailable' }`；发送端 toast 报错，**不导航、不清空 `selectedIds`**（代码路径上根本没有清空逻辑，用户可直接重试）。
- `from` 固定为发送端实际页：`/codesets`、`/diagram-sets`、`/doc-collections`。

三页的选择条仍固定在视口底部（`fixed bottom-5 z-30`）；选择条可见时给滚动容器加 `pb-28`，长列表末项不再被选择条遮挡。

## 3. draft 页参数解析

`draft-page.tsx` 读取三个 query 参数：

- `assets`：`parseCanvasAssets` 做 JSON.parse + 逐字段校验（`asset_kind ∈ {codeset,document,diagram}`、string `id`/`name`），非法条目静默丢弃、整体非法返回 `[]`。
- `selection_key`：`readSelection<unknown>(key, 'draft-assets')` 读回 storage payload，再经 `filterCanvasAssets` 复用同一套逐字段校验。key 非裸 UUID、不存在、过期、kind 不匹配、payload 形状非法——全部不抛出，落为「空 assets + `handoffFailed=true`」。
- 优先级：`assets` 参数解析出非空结果时直接采用，不再读 storage（显式 URL 比临时 storage 更可审计）；只有 `assets` 缺失或整体非法时才尝试 `selection_key`。
- `from`：`safeRedirect(raw, '/paradigms')` 归一化——外链、`//host`、`/\host`、伪协议、空值一律回落 `/paradigms`；合法站内路径（含三个发送端页）原样保留。

解析结果以 props 传给 `ParadigmDraftCanvas`：`assets`、`backHref`、`handoffFailed`。

## 4. 起草取消、防晚返回覆盖、unmount abort

`ParadigmDraftCanvas` 维护 `abortRef: AbortController | null` 与单调递增的 `requestSeq`：

- **发起**：`createDraft()`（首启与 Redraft 共用）先 `abortRef.current?.abort()` 取消上一轮，再新建 controller，`api.paradigms.createDraft(data, { signal: controller.signal })`，序号 `++requestSeq.current`。
- **取消按钮**：仅在 `drafting` 时渲染于 intent 条内（ghost Button，文案 `paradigms.canvas.cancelDraft`）。点击 abort 当前请求并 `setDrafting(false)`；已有 `draft` 状态完全不动。
- **abort 静默**：catch 中 `controller.signal.aborted || seq !== requestSeq.current` 任一成立即直接 return——被取消/被取代的请求 reject 时不弹失败 toast、不写 draft。
- **防晚返回覆盖**：成功路径同样先查 `seq !== requestSeq.current` 再 `setDraft`，连续 redraft 时旧响应即使晚到也被丢弃。finally 中只有最新一轮负责 `setDrafting(false)`，旧轮不干预新一轮的进行态。
- **unmount**：独立 `useEffect` cleanup 中 `abortRef.current?.abort()`。
- **Save**：保持原有 `disabled={saving || drafting}`，drafting 期间不可保存。

## 5. 空态、错误态、移动 aside、控件收编

- **空 assets 引导态**：画布在 `assets.length === 0` 时渲染 `EmptyState`（Sparkles 图标 + 标题 + 说明 + 返回按钮），`drafting` 初始值改为 `assets.length > 0`，`useEffect` 只在有资产时才发起起草——不再出现永久 drafting 死锁，也绝不调用 `createDraft`。返回按钮 `router.push(backHref)`，backHref 已由 draft 页归一化，无合法 `from` 时为 `/paradigms`。
- **handoff 失效错误态**：`handoffFailed=true` 时同一空态切换为「圈选已失效，请返回来源页重新圈选」文案（`handoffInvalid`），仍提供返回按钮，可恢复、不崩溃、不枚举 sessionStorage。
- **header 取消按钮**：原 `router.back()` 改为 `router.push(backHref)`，与空态共用同一条安全返回路径。
- **移动端 aside**：源资产栏在 `lg` 以下渲染 toggle 按钮（`aria-expanded` + `aria-controls` 指向列表面板 id，ChevronDown 随状态旋转），默认折叠；`lg` 及以上 aside 常显（面板 `lg:block`，toggle `lg:hidden`）。
- **控件收编**：标题用 `Input`（`@/components/ui/input`），摘要/正文/适用性三个用 `Textarea`（`@/components/ui/textarea`），保留原有 aria-label、rows 与等宽字体等 className 扩展；不再手写裸 class 的 input/textarea。intent 条内的搜索式输入为既有 strip 设计（label 包裹的内联样式），不在本次四个编辑控件范围内，保持原样。
- **遮挡**：空态/错误态为普通文档流渲染，不涉及固定条；三发送端的底部固定选择条通过滚动容器 `pb-28` 解决遮挡（见 §2）。

## 6. safeRedirect 改动

只增加可选第二参数 `fallback: string = DEFAULT_REDIRECT`：默认调用行为与回落值（`/codesets`）完全不变，五条安全拦截（空值、非 `/` 开头、`//`、`/\`、伪协议）一条未动。draft 页以 `safeRedirect(from, '/paradigms')` 使用。

### 6.1 Codex 纠偏后修正（fallback 安全契约）

- **初版问题**：初版实现让所有拒绝分支直接 `return fallback`，fallback 本身不做校验。若未来有人误传 `safeRedirect('javascript:alert(1)', 'https://attacker.example')`，函数会原样返回外链 fallback——返回值不再保证是安全站内相对路径，属于安全 helper 的契约回退。
- **修正方式**：抽出内部 `normalizeSafePath(value): string | null`，raw 与 fallback 共用同一套校验（空值、非 `/` 开头、`//`、`/\`、伪协议、控制字符剥离）。`safeRedirect` 先算 `safeFallback = normalizeSafePath(fallback) ?? DEFAULT_REDIRECT`，再返回 `normalizeSafePath(raw) ?? safeFallback`。不合法 fallback（外链、`//evil`、`/\evil`、`javascript:`、`data:`、空值等）一律回落 `/codesets`；合法 raw 始终优先于任何 fallback。返回值仍保证以单个 `/` 开头且不以 `//`、`/\` 开头；`DEFAULT_REDIRECT = '/codesets'` 未变。
- **新增测试**：`src/__tests__/safe-redirect.test.ts` 增加「sanitizes the fallback itself」分组 12 个用例（9 种不合法 fallback × 无效/攻击 raw → `/codesets`；合法 raw 在恶意 fallback 下仍优先；合法自定义 fallback `/paradigms` 继续生效）。
- **复跑结果**：
  - `npm run test -- src/__tests__/safe-redirect.test.ts src/__tests__/lib/safeRedirect.test.ts` → 2 files / 53 tests 通过；
  - `npm run test -- <draft-canvas-cancel + draft-handoff-navigation + safe-redirect + selection-handoff + lib/safeRedirect 共 5 文件>` → 5 files / 88 tests 通过；
  - `npm run typecheck` 通过；`npx eslint src/lib/safeRedirect.ts src/__tests__/safe-redirect.test.ts` 0 输出；`git diff --check` 通过。

## 7. 测试与自检结果（Kimi 自跑，本工作区）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 新增定向单测 | `npm run test -- src/__tests__/paradigms/draft-canvas-cancel.test.tsx src/__tests__/paradigms/draft-handoff-navigation.test.ts src/__tests__/safe-redirect.test.ts` | 通过，3 files / 41 tests，Vitest 4.1.0 |
| 旧相关回归 | `npm run test -- src/__tests__/paradigms/selection-handoff.test.ts src/__tests__/lib/safeRedirect.test.ts` | 通过，2 files / 36 tests（T4-A 交接与既有 safeRedirect 用例全绿，证明默认行为未变） |
| 类型检查 | `npm run typecheck`（`tsc --noEmit`） | 通过，无输出 |
| 定向 ESLint | `npx eslint <10 个改动/新增的 ts/tsx 文件>` | 通过，0 输出 |
| 空白检查 | `git diff --check` | 通过 |
| messages 合法性 | `python3 json.load` × 6 | 六个 locale 文件均可解析 |

## 8. 范围声明

- **未实施 T4-C 融合页**：`FusionParadigmCanvas.tsx` 及相关融合路由未触碰；`fusion-ids` kind 仅在测试中作为「kind 不匹配」反例出现。
- **未部署**：未执行任何部署、Docker、服务启动/停止命令，未触碰 `:3000`。
- **未越权写**：未改 package/lockfile、OpenAPI、Studio、Tack、后端、Docker、部署文件；messages 仅新增 `paradigms.canvas` 下 6 个 key。

## 9. 偏差披露

- intent 条内的搜索式 `<input>` 与 Redraft `<button>` 保持既有 strip 设计未收编——任务要求的控件收编范围是标题/摘要/正文/适用性四个编辑控件，已全部改用 `Input`/`Textarea`。
- 空态与 handoff 失效态共用一个 `EmptyState`（仅文案不同），未引入独立错误页组件；两者均可通过返回按钮恢复，满足「可恢复错误/空态」要求。
- **过程偏差一（read scope）**：初始实现阶段曾整体列出 `src/components/paradigms/` 目录内容；prompt-27 的 read scope 是精确文件列表，并未允许该目录整体 listing。该操作为项目内只读、无写入副作用、未触及工作区外路径，不构成代码风险，但属于 read-scope 越界，特此披露。
- **过程偏差二（编辑事故，已修复）**：prompt-28 纠偏阶段整文件重写 `src/lib/safeRedirect.ts` 时，一度把 `[\u0000-\u001F\u007F]` 正则转义写成字面控制字符，`grep` 报 `binary file matches`。随后已用脚本修回文本转义序列，并复核 `file` 输出为纯 UTF-8 文本；修复后 `safe-redirect` 相关测试（含 lib 旧用例）、全量 T4-B 定向测试、`typecheck`、ESLint、`git diff --check` 全部复跑通过，无剩余代码风险。
