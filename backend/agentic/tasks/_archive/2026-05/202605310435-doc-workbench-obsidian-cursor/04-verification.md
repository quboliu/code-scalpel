# 04 部署与验证

## 文档信息

- Task ID: 202605310435-doc-workbench-obsidian-cursor
- 日期: 2026-05-31
- 说明: 本文件按切片滚动记录。当前已完成 **S-1（CM6 Live Preview spike）**。

---

## S-1 · CM6 Live Preview spike

### 目标

打掉全案最大技术不确定点：CodeMirror 6 + 自造装饰能否做出 Obsidian 式 Live Preview——边打边渲染、语法随光标揭开、markdown 保持真源、中文输入不破。

### 技术路线（经研究 + codex 双轨确认）

- **基于官方 `@codemirror/*` 自造装饰层**，不依赖任何现成"全家桶"包（最贴目标的 `codemirror-live-markdown` / `@atomic-editor/editor` 均 2026 新生 alpha/单人/star 个位；`codemirror-rich-markdoc` 停更+未发 npm+耦合 Markdoc）——对长期维护项目都是供应链风险。
- React/SSR：手动管理 `EditorView`（`useEffect` 创建 + `destroy`），模式切换走 `Compartment.reconfigure` 不重建实例；`next/dynamic ssr:false` 包裹。
- 装饰：`ViewPlugin` 遍历 `view.visibleRanges` 内 lezer 语法树，inline 内容 `Decoration.mark` 加样式、语法符号 `Decoration.replace({})` 隐藏；监听 selection 判断光标是否在元素内决定揭开/收起。

### 锁定依赖（worktree 实装，dedup 单实例已核）

```
@codemirror/state@6.6.0  @codemirror/view@6.43.0  @codemirror/language@6.12.3
@codemirror/lang-markdown@6.5.0  @codemirror/commands@6.10.3  @lezer/markdown@1.6.4
```

> 注：`@uiw/react-codemirror@4.25.10` 也已装，但最终采手动 EditorView 方案、未使用——进生产前评估移除。

### 产物

- `web/app/src/components/doc-collection/markdown-live-preview.ts`：装饰层（ViewPlugin + Decoration + 光标揭开 + IME composing 守卫 + 主题 + modeExtension）。
- `web/app/src/components/doc-collection/MarkdownLiveEditor.tsx`：React 壳（手动 EditorView + Compartment 切模式 + externalUpdate annotation + addToHistory(false)）。
- `web/app/src/app/cm6-spike/page.tsx`：**临时** spike 验证页（含中文样例 + live/source 切换 + 真源回显）。**真集成落地后删除**。

### 验证方式（症状级，puppeteer-core + 系统 chromium 真实交互）

dev server `next dev -p 4123`，脚本 `/tmp/cm6-spike-test.js` 真实点击/打字，programmatic 断言 + 截图。

| 验证项 | 结果 | 证据 |
| --- | --- | --- |
| Live 渲染挂载 | ✅ | `liveMounted=true`；截图 cm6-1-live |
| **光标揭开语法** | ✅ | 点入 `**粗体中文**` → 可见星号 `0→4`，精确只露该元素；截图 cm6-2-reveal 显示 H1 同步"收起" |
| Live 隐藏标记 | ✅ | 初始可见 `*` 数 = 0（所有粗/斜标记隐藏）|
| Source 全可见 | ✅ | `sourceShowsHash & sourceShowsStar = true`；截图 cm6-3-source |
| 打字更新真源 | ✅ | `typingUpdatesSource=true` |
| 中文输入 | ✅（基础）| `cjkTyped=true`，"追加ABC中文"正确进真源 |

### 结论

- **路线成立，S-1 通过。** 最大不确定点消除：CM6 自造装饰可做 Obsidian Live Preview，markdown 真源 + agent proposal 链路无需改造的前提成立。
- **遗留到生产前必测**：真机中文/日文 **IME composition**（puppeteer 的 `keyboard.type` 是直接插字符，非合成输入，未真正覆盖 IME composition；研究已标为最大风险点）。
- codex 复审意见（正确性/排序/嵌套 inline/性能/IME）见下方追加。

### codex 复审（已完成，triage 如下）

**进生产前必修 → 本 spike 已当场修复并复验：**

1. **嵌套 inline 坏**：装饰成功后 `return false` 跳过子节点，`***粗斜***` / `` **a `code` b** `` 失效。
   修复：反转返回——隐藏时 `undefined` 继续下探（支持嵌套），揭开时 `false` 停子树。
   复验：截图 cm6-4-nested，"粗斜体三星"同时粗+斜、"加粗里带 `行内码`"加粗且行内码渲染 ✅
2. **Setext 标题半实现**：只给首行加样式、underline `---` 不隐藏。修复：spike scope 移除 Setext，只做 ATX ✅
3. **选区闭区间过度揭开**：非空选区相邻即误揭开。修复：非空选区改半开 `from < to && to > from`；空光标保留含边界（便于首尾落点编辑）✅

**生产硬化（spike 可接受，记录延后到真集成 S-1）：**

4. **IME guard 不足**（研究 + codex 双标的 #1 风险）：composing 期间 docChanged 仍重建装饰；compositionend 若无 transaction 装饰可能停在旧态。
   生产必做：插件记 `wasComposing/needsRefresh`，composing defer 重算 + `compositionend` DOM handler 派轻量 transaction 强刷；外部 value 同步在 composing 时排队。**真机中文/日文 IME 必测**。
5. **外部 value 全文 replace**：影响 selection/scroll、长文性能差、可能覆盖用户刚输入。生产引版本号/last-applied ref + 最小 diff，composing 中延后同步。

**低风险（spike 可接受）**：`addDelimitedInline` fallback 无越界；每次 selectionSet 重扫 viewport 当前可接受，待加 block widget/图片/代码折叠时再上 StateField 缓存。当前无真 widget，点击穿透非现存 bug。

### S-1 总结

路线成立、三处必修已修复复验，CM6 live-preview 组件作为后续切片的可靠地基。两项生产硬化（IME、受控同步）已明确记录，纳入真集成时的 S-1 收尾与 S-5 范围。

---

## S-2 · IA-1 外壳骨架

### 目标

把旧「3 栏 10 面板」坍缩为 IA-1：文档主区（主角）+ 单条 AI 副栏 + 顶栏次要动作 + 抽屉宿主。本切片只立骨架与布局，业务逻辑（doc-creation API / 对话 / proposal）后续接入。

### 产物

- `components/doc-workbench/DocCanvas.tsx`：文档主区，三档视图切换（live/source 走 S-1 编辑器、reading 复用 MarkdownView），限宽居中书感留白；diff 评审档留 S-5。
- `components/doc-workbench/DocWorkbenchShell.tsx`：IA-1 布局——顶栏（标题切换 + 保存徽标 + 历史/分享图标 + 发布 + AI 开关）、中央 DocCanvas、右侧 AI 助手副栏（对话流占位 + composer 占位，S-3 接入）。
- `app/doc-shell-spike/page.tsx`：**临时**布局验证页（真集成落地后删除）。

### 验证（dev server + chromium 截图）

| 验证项 | 结果 |
| --- | --- |
| tsc | exit 0 |
| 布局渲染 | ✅ 截图 shell-1：顶栏 + 文档主角 + 单 AI 副栏，无面板墙 |
| 文档为主角 | ✅ 中央限宽居中，Live Preview 渲染正常 |
| 视图切换条 | ✅ Live/Source/Reading 三档 |
| AI 副栏 | ✅ 可一键收起让文档独占全宽（顶栏 Sparkles 开关）|

### 结论

IA-1 骨架成立、可视验证通过。后续：S-3 接对话流到 AI 副栏、S-4 @ 上下文、S-5 行内 diff（含 DocCanvas 第四档 diff 视图）、S-6 tool 内联、S-7 视觉 token + i18n + 真集成（替换旧 page.tsx、删除 spike 页）。

---

## S-3 · 对话流接入 AI 副栏

### 目标

把 doc-creation 创作闭环接进 AI 副栏：下指令 → AI 生成 proposal → 副栏内预览 + Accept/Reject → 采纳回写文档。

### 关键决策（有据偏离 ADR「优先复用 draw chat」）

侦察发现：① doc-creation 的 `generatePlan` 是**请求/响应、非流式**（不同于 draw 的 SSE）；② 复用 draw 的 `AIChat` 需先抽出 `GenericChatShell` + 通用流式 hook，会改动 draw 代码、有 destabilize 风险。
**决策**：S-3 建 doc 专用、自包含的 AI 副栏（复用视觉模式 + `MarkdownView` 渲染 proposal 预览），不entangle draw；「抽公共 chat 壳」列为后续重构。理由：doc 非流式更简单，自建成本低于安全地泛化 draw。

### 产物

- `useDocCreationChat.ts`：对话 hook——`send(goal)` → `createPlan` → `generatePlan` → proposal；`accept` → `applyProposal` 回写 markdown；`reject` → `rejectProposal`。
- `DocAiRail.tsx`：副栏 UI（用户气泡 + 助手卡 proposal 预览 + 采纳/拒绝 + composer，Enter 发送）。
- `DocWorkbenchShell` 接入 `documentId` + `onDocumentUpdated`，替换占位副栏。
- `doc-shell-spike` 升级为真建 draft 提供真实 documentId。

### 验证（真后端 e2e，非模拟）

先 curl 冒烟确认闭环可用：登录拿 token → createDraft → createPlan → generate → proposal 落库（status=pending, preview 1103 字, agent 真跑）。
再 puppeteer 端到端（注入真实 token，打 localhost:8080 真后端，CORS=`*`）：

| 验证项 | 结果 |
| --- | --- |
| 真建 draft | ✅ draftCreated |
| AI 生成 proposal | ✅ 真 agent 产出，副栏卡内 MarkdownView 预览（截图 s3-2）|
| 采纳回写文档 | ✅ docUpdated：canvas 137 → 674 字，AI 全文（含 GFM 表格/行内码）经 Live Preview 正确渲染（截图 s3-3）|

### 观察（印证 S-4 必要性）

测试指令未附源项目，agent 因「缺少 project_id」产出的是"分析报告"而非简介本身——**机制完美，内容受限于无 @ 上下文**，正是 S-4 @项目/@图集/@模板 要解决的。

### codex 复审（已完成，triage）

codex 总判定：S-3 作为验证切片可合入，但别直接当生产副栏上线。

**当场修复并复验（tsc 0 + e2e 重跑通过 137→389 字）：**
1. **网络级互斥**：加 `inflightRef`（send/accept/reject 共用），accept/reject 按 proposal 粒度防重复点（原 `busy` state 挡不住同闭包连点）。
2. **卸载 / stale 守卫**：`mountedRef` 防卸载后 setState；`docIdRef` + 请求前后比对 + `proposal.document_id === 当前文档` 校验，防长 generate 返回后串到已切换的文档、防把旧文档 markdown 写进当前 canvas。
3. **proposal 状态机**：generate 返回非 `pending`（如 conflicted）不显示为可采纳；accept 仅 `pending` 可点；apply 409/conflict 转 conflicted 态并提示"文档已变化，请重新生成"。
4. **回写安全**：优先用 `revision.markdown_snapshot` 权威值，缺失则不更新（去掉 `?? ''` 清空 canvas 的危险兜底）。

**记录延后到生产（较重 / 依赖后续切片）：**
- **operation_intent**：固定 `rewrite_document` 对"追加一段"不安全（后端映射成 replace_document）；需指令分类或显式模式选择 → S-4/S-5 范围。
- **长 generate 无取消/进度**：仅 spinner；生产需 AbortController + 超时文案 + 重试，理想改 server job + polling/SSE。
- **多轮 refinement**：每次 send 新建 plan，"再短一点"类追加会丢上轮上下文；生产需复用/更新 active plan 或引入 session。
- **apply 后全量一致性**：spike 页仅本地 state；生产需 invalidate canvas/current revision/proposal list/revision list（依赖 S-7 真集成）。

### S-3 总结

对话闭环真后端 e2e 通过且经 codex 复审硬化（互斥/卸载/stale/状态机/回写安全四项必修当场修复）。四项生产硬化明确记录，分别归入 S-4（intent）、S-5（评审态）、S-7（一致性）及独立 UX 任务（取消/进度、多轮 session）。

---

## S-4 · @ 上下文托盘

### 目标

统一的 @ 机制把创作上下文挂进对话，解决 S-3 观察 + codex 标的「无源上下文 → agent 产 meta 报告」问题。

### 产物

- `DocContextTray.tsx`：composer 上的「上下文」按钮 → popover，分区列出 **@项目（取证）** 与 **@模板（定结构）**；选中成可删 chip。
- `useDocCreationChat`：新增 `sourceProjectIds` / `templateVersionId`，走 `attachRef`（避免数组身份变化致 useCallback churn / stale），注入 `createPlan`。
- `DocAiRail`：持有 context state，传入 hook。

### 范围取舍（有据）

createPlan 支持 `source_project_ids`（@项目）、`document_template_version_id`（@模板），**无 diagram_set 参数** → **@图集 本切片不做**，待后端 plan_json 路由后补（记录在 CONTEXT.md / 本文件）。

### 验证（真后端 + chromium）

| 验证项 | 结果 |
| --- | --- |
| tsc | exit 0 |
| @ picker 拉真实列表 | ✅ 列出 7 个真实种子项目（zod/fastapi/leveldb/redis/tokio/spring-core/prometheus）+ 模板分区（截图 s4-1）|
| 选中成 chip | ✅ 选 zod → ✓ 高亮 + composer 上方可删 chip（截图 s4-3）|
| 流入 createPlan | ✅ 经 hook attachRef → source_project_ids |

### 说明

@项目挂上后 agent 即有真实代码库可取证，proposal 内容质量预期从"分析报告"转为真简介（取决于该项目已有图谱分析数据）；本切片证明了上下文挂载与 API 注入链路，内容质量提升属 agent 侧、不在前端验证范围。

### codex 复审（已完成，triage）

codex 确认 `attachRef` 时序无 bug（send 时读最新 committed context 并解构成当次快照）、模板单选语义正确。

**当场修复（tsc 0 + picker 重验通过）：**
1. **High：`projects.list()` 漏项目**——默认 `page_size=20`、`include_public=false`；改为 `{ page_size: 100, include_public: true }`（与主页面一致），不漏项目与公共项目。
2. **High：错误重试死循环**——catch 后 data=null + finally setLoading(false) 会再触发 effect 狂打 API；`err` 加入 effect guard 阻止重试，错误态加显式「重试」按钮（清 err 重新拉取）。
3. **Medium：模板丢版本号**——label 改 `{template_name} v{version_no}`，多 active version 不致选错。
4. **Medium：卸载 guard**——加 `mountedRef`，guard setData/setErr/setLoading。
5. chip/row 长名加 `title`。

**修正认知**：codex 指出 @图集 **可经 `createPlan.plan_json.diagram_set_ids` 路由**（主页面即如此），非"无参数支持"。注释已订正；@图集 列为快速 follow-up（本切片不做以免 scope creep）。

### S-4 总结

@ 上下文托盘真后端验证通过（列真实项目/模板、选中成 chip、流入 createPlan），经 codex 复审硬化（漏项目/重试循环两项 High 当场修复）。@图集 路由已明确（plan_json），列 follow-up。

---

## S-5 · Cursor 行内 diff 评审

### 架构决策（经 codex 决策讨论，收窄 ADR）

后端 `applyProposal` 整体原子应用、无 partial-apply 端点。codex 讨论结论：**方案 B**——文档内行内 diff 可视化（只读）+ 整体「采纳(applyProposal)/拒绝」，保住 agent_suggestion 溯源与 proposal 状态机；纯前端 per-hunk + updateDraft（方案 A）切断审计语义，否决。**「逐块/逐 operation 采纳」登记为依赖后端 operation-level partial-apply 的 follow-up**。ADR-0008 已加「修订」记录。

### 产物

- `MarkdownDiffView.tsx`：用 **`@codemirror/merge` `unifiedMergeView`**（只读、`mergeControls:false`）渲染当前 vs 提案的文档内行内红绿 diff。
- `DocCanvas` 加 `review` prop → 有待评审 proposal 时主区切「评审改动中」渲染 diff。
- `DocWorkbenchShell` 提升 `useDocCreationChat` 统一编排：据"最近 ready proposal"算 `review={original:当前 value, proposed:proposal.preview_markdown}` 驱动 canvas diff。
- `DocAiRail` 重构为**纯展示组件**（props 驱动），消息流/采纳/拒绝/@托盘 由 shell 注入。
- `cm6-diff-spike`：**临时** diff 隔离验证页（真集成后删除）。

### 验证

| 验证项 | 结果 |
| --- | --- |
| tsc | exit 0 |
| diff 渲染 | ✅ 隔离 spike：`@codemirror/merge` 真渲染行内红绿（cm-deletedLine/cm-insertedLine/cm-changedText 等类齐全），删除行红底、新增行绿底、左侧变更条（截图 diff-spike）|
| 评审态联动 | ✅ e2e：proposal ready → 主区自动进「评审改动中（当前↔提案）」；采纳后 diff 清除、文档更新（diffViewShown/diffCleared=true）|

### codex 复审（已完成，triage）

codex 确认：纯展示重构无 proposal 粒度回归；`@codemirror/merge` unified diff + 整体采纳 + `preview_markdown` 作 proposed 方向正确（后端 GeneratePlan 把 preview 写成应用 patch 后的全文，append/replace 亦然——当前 proposal 无"仅片段 preview"问题）。

**当场修复（tsc 0 + e2e 流程复验）：**
1. **High：多 ready proposal 错位**（主区显 B 的 diff、却点 A 的采纳）——hook 暴露 `hasPendingReview`，有未处理 ready proposal 时 `send` 被 ref 守卫拦截 + 副栏禁 composer 并提示"请先采纳或拒绝当前提案"。**单 active proposal** 成立。
2. **High（便宜部分）：跨文档 diff**——review 派生加 `proposal.document_id === documentId` 校验。
3. **#5：accept/reject 期间无 busy**——accept/reject 现 setBusy(true/false)，评审操作期 composer/按钮禁用。

**记录延后到生产：**
- **冻结 review 快照**：`original` 用活 `value`，评审期若 autosave/refetch 改 value 则 diff 失真；生产应在 proposal ready 时冻结 `{originalSnapshot, proposedSnapshot, baseRevisionId}`，value 变化标 stale/清空 review。
- **后端显式 `proposed_markdown`/`result_markdown` 字段**（替代依赖 preview_markdown 语义约定）；或前端按 patch 对 frozen original 复算 proposed 并与后端校验。
- 评审中动态更新用 transaction 而非整体重建（当前重建 spike 可接受）。

### S-5 总结

行内 diff 评审落地：`@codemirror/merge` 渲染文档内红绿 diff（隔离 spike 铁证）+ 整体采纳/拒绝走 applyProposal（保溯源与状态机），评审态与对话流联动（ready→主区 diff，采纳→清除+更新）。codex 决策讨论定方案 B、复审 3 项必修当场修复（单 active proposal / 跨文档校验 / busy）。逐块采纳 + 冻结快照等记录延后（依赖后端 partial-apply / 显式 proposed 字段）。

---

## S-6 · agent tool 内联活动（去面板化）

### 目标

DLP / 网页搜索 / 项目发现 / trace 等不做面板，作为 agent 内置 tool 在对话内联露出（Claude Code 式）。

### 实现

doc-creation proposal 自带完整 ReAct trace（`getProposalTrace` → steps：reason/act、tool_name、status、duration）。S-6 在助手卡内加可折叠「查看过程」，**lazy** 拉 trace 并以 `DocTraceTimeline` 内联渲染：reason 步=思考行（🧠 + reasoning），act 步=工具 chip（🔧 tool_name + 成功/失败 + 耗时）。DLP/搜索/分析等 tool 都在此以 act 步自然露出，**无独立面板**。

### 产物

- `DocTraceTimeline.tsx`：reason/act 步内联时间线。
- `DocAiRail` MessageRow：lazy 拉 `getProposalTrace` + 折叠「查看过程」。

### 验证（真后端 + chromium）

| 验证项 | 结果 |
| --- | --- |
| tsc | exit 0 |
| 「查看过程」内联 | ✅ 展开渲染 41 步 trace：思考行 + 工具 chip（`list_packages`/`search_tools` + 状态 + ms），截图 s6-trace |
| 无面板 | ✅ tool 活动只在对话卡内，主区/侧栏无 DLP/搜索面板 |

### codex 复审（已完成，triage）

codex 确认无正确性问题：hooks 顺序对（3 个 useState 在任何 return 前固定调用）、list state 复用安全（key=m.id + 按 id patch）、replace_document 展示 trace 合理、`status !== 'generating'` 显示 toggle 语义成立。

**当场修复（tsc 0 + e2e 复验）：**
1. **P1：trace 拉取失败被永久缓存空**——加 `traceError`，失败不缓存空 steps（保 null 可重试）+「重试」按钮。
2. **P1：缺 mounted/stale guard**——MessageRow 加 `mountedRow` ref，guard setSteps/setTraceError/setLoadingTrace。
3. **P2：状态非 failed 一律绿**——`StatusIcon` 显式映射 success/failed/running/pending/未知。
4. **P2：长 reasoning 撑爆卡**——reasoning `line-clamp-3`。

**记录延后到生产**：tool input/output 脱敏摘要（query/package/result count/error，不全量 dump）、大 trace（几百步）截断/虚拟列表、AbortSignal。

### S-6 总结

agent tool 内联活动落地：proposal trace 以 Claude Code 式可折叠时间线内联呈现（思考 + 工具 chip + 状态/耗时），DLP/搜索/分析等 tool 在此自然露出、无面板。codex 复审 2 P1 + 2 P2 当场修复，tool 摘要/虚拟列表记录延后。

---

## S-7 · 视觉 C1 + i18n + 真集成

### S-7c 真集成（核心，已完成）

把新 shell 接进真实 `/workbench/doc`，替换旧 3119 行单文件。

- 旧页 `git mv` 为 `page.legacy.tsx`（保留一个 release 周期供回滚，符合 03 §9）。
- 新 `page.tsx`：只管文档生命周期——`listDrafts` 列表 + 切换器、`createDraft` 新建、`getDraft` 加载、防抖 `updateDraft` 保存（saveStatus 徽标）、`onDocumentUpdated`（AI 采纳后服务端已落 revision，仅反映、取消待保存）。其余（编辑器/AI/diff/trace）全在 DocWorkbenchShell。
- DocWorkbenchShell 加文档切换器下拉（列表 + 新建 + 当前高亮）+ saveBadge + 条件发布按钮。
- 发布需选 project/space（旧页 PublishToSpacePanel），**发布对话框列为 S-7 follow-up**，当前不接 onPublish、隐藏发布按钮。
- 删除 3 个临时 spike 页（cm6-spike / doc-shell-spike / cm6-diff-spike）。

**验证（真后端 + chromium，含 dashboard auth）：** 注入真 token → `/workbench/doc` 无重定向、shell 渲染、真实 draft（137 字）加载进 Live Preview、文档切换器列出 15 个真实 draft + 新建；tsc 干净。截图 s7-1-page：全站 TopNavbar + 新 shell（切换器/已保存/视图切换/Live Preview/AI 副栏）。

> 注：验证期 e2e 在真 DB 造了多个测试 draft（"S-3 验证文档"/"未命名文档"等，共约 15），切换器可见。无 delete API，**清理（is_archived）列为收尾项**，给用户归档 SQL。

### S-7b C1 文档画布排版（已完成）

Live Preview 正文 token：16px / 1.8 行高、字色 #1f2328、字间距、标题分级留白，配 DocCanvas `max-w-3xl` 限定行宽——文档从"网页段落"转为"文稿"观感。真页面截图 s7b-typo 确认。

### S-7a i18n（已完成）

派 general-purpose subagent 全量抽取（机械活），独立验证：

- **48 个 `workbench.doc.*` key × en/zh**（96 行）加进 `i18n.tsx`，分 shell/canvas/rail/context/trace/chat/save 七簇；复用 `common.retry`。
- 8 文件改用 `t()`：6 个 doc-workbench 组件 + `useDocCreationChat`（hook 调 useI18n）+ 真 page.tsx；`useCallback` 依赖补 `t`（memoized 稳定）。
- 文档**正文内容**（用户/agent 写的）不译；视图 tab "Live Preview/Source/Reading" 保英文一致。
- 修掉 subagent 在 `loadTrace` 里 `const t = getProposalTrace()` 遮蔽 i18n `t` 的 code smell（rename trace）。

**验证（真页面 + chromium 中英切换 + chat 流程）：**

| 验证项 | 结果 |
| --- | --- |
| tsc | exit 0 |
| 英文渲染 | ✅ 切 EN 后 "AI writing assistant"/"Saved"/"Describe what you want…"/"Context" 全英文、无残留中文（截图 s7a-en）|
| 中文渲染 | ✅ 切回中文 chat 流程匹配"正在生成/采纳"|
| i18n 后 chat 流程 | ✅ 发指令→proposal 生成正常（hook i18n 未破）|
| 正文不译 | ✅ 文档 markdown 内容保持原样 |

### S-7 总结

真集成（新 shell 替换旧 3119 行 page.tsx）+ C1 书感排版 + 全量 i18n（en/zh）全部落地并真页面验证。发布对话框（需选 project/space）列 follow-up。整个 doc workbench 重构（S-1..S-7）完成。
