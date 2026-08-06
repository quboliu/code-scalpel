# 切片 3（Cody 全局总 agent）实施记录

task: 202606030216-composer-mention-slash
本文件补充 03-design.md，专记 Cody 切片的需求 / 现状 / 设计 / 验证 / 交付。
切片 1（共享 Composer + draw）/ 切片 2（doc）/ 切片 4（code-agent + pkg/agent resolver）已在 base。
本切片严格按 **ADR 0015 §三-bis 修订决策**：稳定全集 registry + 页面感知默认引用，
**绝不**按路由切注册表（初稿被推翻的错误方向）。

---

## 1. 需求摘要

把 Cody（全局 AI 总 agent）的纯 textarea 输入换成共享 `<Composer>`，接入：
- `@` 引用 kind = **全部 5 种**（codeset / diagram_set / document / writing_paradigm /
  diagram_paradigm），**不按路由增删**。
- `/` 命令 = 内置 `/clear` + **全集 skill**（跨 code / document / draw 类别）。
- **页面感知 = 默认引用（加法）**：当前页主对象自动预挂成可删的默认 `@` 引用：
  - `/workbench/draw`（hash `#diagram=` / `#load-diagram=`）→ `@diagram_set:<id>`
  - `/workbench/doc`（query `?doc=<id>`）→ `@document:<id>`
  - `/codesets/<id>/*` → `@codeset:<id>`
  - 其余路由 → 无默认引用（仅稳定 registry）。
- 发送路径携带结构化 `references[]` + `command`（`skill_slug`），后端水合。

约束：加法式向后兼容；**不碰共享 composer 组件**；复用 slice-4 `pkg/agent` resolver；
不碰 docker / live stack。

---

## 2. 现状摘要（改动前）

### 前端
- Cody 输入有三处表面：`bar`（收起单行 `<input>`，快速启动）、`fullscreen`（`<textarea>`
  + 圆形发送钮）、`panel`（用 `components/advisor/chat-input.tsx` 的 `ChatInput`）。
- 三者均 `sendMessage(text)` → `useAdvisorStore.sendMessage` → `api.advisor.chat`
  / `publicChat`（`{message, conversation_id?, page_context?}`）→ 后端 SSE。
- 页面感知已有半套：`useCodyPageContextStore`（`syncPath(pathname)` 持 `PageContext`
  快照，序列化进 `page_context`）+ `lib/cody/page-context.ts`（`derivePageContext`
  ROUTE_TABLE）。`PageContext.resources` 已能带 `{type:'codeset', id}`（codeset 路由），
  但 draw/doc 的当前实体 id 在 hash/query，未被 `derivePageContext` 捕获。
- 既有 `PageContext.actions` 白名单 + 动作桥（`request_page_action`）保持不动。

### 后端
- Cody 走 `agent.AdvisorEngine.Chat`/`PublicChat` → `Engine.RunAdvisorChat` →
  `executeFreeForm`（**不是** `RunAsk`）。
- 切片 4 已在 `pkg/agent/references.go` 落地完整 resolver：`composeAskQuery` +
  `resolveReferenceContext`（owner 校验 + 按 kind 分类水合 + 预算截断）+
  `loadCommandSkillPrompt`（arm-the-turn）。`RunAskWithContext` 已复用之。

---

## 3. 设计决策

### 3.1 稳定全集 registry（不按路由切）—— `codyRegistry.tsx`
- 新增 `components/cody/codyRegistry.tsx::buildCodyRegistry`：`referenceKinds` = 全部
  5 kind（各自复用 slice-1 `api.composer.candidates*` fetcher，归一 §A.3）；
  `commands` = 内置 `/clear`；`skillCommandQuery = { targetType: '' }`。
- **空 target_type 的语义**：后端 `ListSkillsFiltered`（`SkillFilter.TargetType==""`）+
  `scope=available`（非 nil UserID）→ 返回该用户**跨类别全部可见 skill**（system + 自有）。
  这正是 Cody「稳定全集」。**零 Composer 改动**即拿到全集。

### 3.2 页面感知 = 默认引用（PageContext 层最小扩展）—— `derivePrimaryReference`
- `lib/cody/page-context.ts` 新增 `derivePrimaryReference(pathname)`：读 `window.location`
  （pathname + hash + search）推导当前页主对象 `{kind,id}`（draw hash / doc query /
  codeset path）。其余路由返回 null。**不动** `derivePageContext` 的 ROUTE_TABLE / actions
  白名单，纯加法。
- Cody.tsx 用一个 effect 在 `pathname`（+ `hashchange`/`popstate` 驱动的 `locationNonce`）
  变化时：摘掉上一页默认引用 → 预挂当前页默认引用（去重；用户删除后不回灌）→ 异步
  `fetchReferenceLabel` 回填友好 label（chip 不显裸 UUID）。镜像 code-agent 自动挂 codeset 的 UX。
- 不引入 `useSearchParams`（避免 Next.js 静态页 Suspense 约束，Cody 也挂在 `app/page.tsx`），
  改 `hashchange`/`popstate` 监听 + 读 `window.location`。

### 3.3 接入表面 —— panel + fullscreen 用 Composer；bar 保持纯 input
- `panel` 与 `fullscreen` 的会话输入换成 `<Composer registry={codyRegistry} .../>`，受控
  `composerDraft` / `composerRefs` / `composerCommand`。发送清正文 + 命令 chip，**保留**
  引用托盘（多轮追问复用上下文，用户可手删）。
- `bar` 是收起态快速启动单行 `<input>`（64px 高，放不下托盘/浮层），保留原样；发送即
  `expand()` 展开为 panel。这是有意取舍，非遗漏。

### 3.4 后端复用 slice-4 resolver（不重复造）—— `RunAdvisorChatWithContext`
- `Engine` 新增 `RunAdvisorChatWithContext(... refs, command ...)`，内部调 slice-4 的
  `composeAskQuery(db, userID, query, refs, command)` 折进本轮 query，再走原 `executeFreeForm`。
  `RunAdvisorChat` 委托给它（nil → 行为不变）。**与 `RunAskWithContext` 同形，零 resolver 重复。**
- `AdvisorEngine.Chat`/`PublicChat` + advisor handler 的 `chatRequest`/`publicChatRequest`
  加 `references[]`/`command`（`agent.Reference`/`agent.CommandInvocation`，加法可选）。
- PublicChat owner-scope 到匿名 public user → 访客 `@` 的引用自然解析为空（安全）。

### 3.5 已知限制（契约偏离，明确记录）
- **`/` 列表「分组 + 排序」未实现**：ADR §三-bis 要求「按类别分组 + 当前页相关排最前」。
  共享 `Composer`/`MentionPopover` 当前把 skill 渲染为**扁平列**（无分组头、无路由排序），
  其渲染与 skillCommandQuery 单 target_type 拉取均写在 `components/composer/*`。本切片硬约束
  **「不碰 composer/*，consume only」**，无法在不改 Composer 的前提下加分组/排序渲染。
  → 本切片交付：稳定全集（内置在前、skill 在后）+ 全集可调；分组头 + 路由排序留作
  **后续 Composer 渲染增强**（需放开「改 composer」许可，应作为 composer 组件自身的能力，
  令 draw/doc/code 也一并受益）。已向 orchestrator 标注此冲突，不静默违反任一硬约束。

---

## 4. 验证

- 后端：`go build ./...` 全绿；`go test ./pkg/agent/... ./pkg/api/advisor/...` 通过
  （含 `TestListSkillsFiltered`，确认 slice-4 / §A.4 过滤无回归）。
- 前端：`npm ci` → `npx tsc --noEmit` 零错误；`npm run build` `✓ Compiled successfully`。
- 未碰 docker / live stack（symptom 级 live 验证留主控集成后用 frontend-verify 跑）。

---

## 5. 交付与闭环

- 已完成：稳定全集 registry、页面感知默认引用（draw/doc/codeset）、panel+fullscreen 接 Composer、
  发送携带 references[]/command、后端复用 slice-4 resolver、i18n en+zh、type-check + build + go test 全绿。
- 未完成（明确）：`/` 分组 + 路由排序（受「不碰 composer/*」硬约束阻塞，见 3.5）。
- 无回归：slice 1/2/4 的 composer 组件、drawchat/code-agent resolver、`/agent/skills` 过滤均未改。
</content>
</invoke>
