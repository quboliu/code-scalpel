# 03 方案设计 —— Cody 全局智能体

## 总体

照搬 spike v3 已验证架构到生产路径 `web/app/src/components/cody/`，复用现有 SSE store 与聊天子组件，退场旧 advisor widget/icon。**单一持久 shell**（永不卸载、无 layoutId）是防残影的核心约束（ADR0009）。

## 组件结构（新增 `components/cody/`）

- **`Cody.tsx`**（生产版，等价 spike `page.tsx` 的 shell 部分）：
  - `'use client'`，挂在 `app/(dashboard)/layout.tsx`，**永不卸载**。
  - 形态 `form: inline|bar|panel|fullscreen` 来自 store；position `x/y` motionValue（drag 写、mode 变化命令式 `animate(x, fx)`）；size `width/height` 走 `animate(spell)`。
  - `inline` 锚 navbar 左区栖木；`bar/panel` 居中（`(vw-640)/2`, `0.16*vh`）；`fullscreen` 铺满。
  - 拖拽 `useDragControls` + 仅 header/横条空白起拖；仅 `onDragEnd` 写 store 的 position；视口内 clamp。
  - 快捷键 `Ctrl+`` ` 切换、`Esc`（open 时）回收。
  - flying：summon/recall 起 ~650ms 展翅。
  - 内容按 form 渲染：inline=仅 `CodyParrot`（点击 summon）；bar=parrot+单行输入+kbd；panel/fullscreen=header(parrot+标题+全屏/✕) + 复用 `ChatMessage` 列表 + `StreamingMessage` + 复用 `ChatInput`。
  - fullscreen 额外含**会话历史侧栏**（搬 `/assistant` page 的 sidebar 逻辑，达成功能不退化）。
- **`CodyParrot.tsx`**（等价 spike `Parrot.tsx`）：SVG 吉祥物，只吃 `state`，自含占位级 idle（bob/blink/preen/sway）+ flying 展翅。**rich 动作 follow-up 派 codex**，对外契约 `state` 不变。

## store 改造（`stores/useAdvisorStore.ts` 原地扩展，不新建）

- 形态字段：删 `mode: fullscreen|widget|hidden` + `widgetOpen`，改 `form: 'inline'|'bar'|'panel'|'fullscreen'`（默认 `inline`）。
- 新增 `position: {x:number;y:number}|null`（null=默认锚点）。
- 新增 actions：`summon()`（→bar）/`recall()`（→inline，保留会话=最小化）/`expand()`（bar→panel）/`toggleFullscreen()`/`setForm(f)`/`setPosition(p)`。
- `sendMessage/stream/loadConversation*/cancelSession/...` 全保留不动（SSE 链路复用）。
- persist `partialize` → `{ conversationId, form, position }`（form 持久使深链/刷新回到上次形态；可选——也可每次回 inline，实现时取 inline 为安全默认，仅 position 持久）。

## 挂载改造

- `layout.tsx`：`<AdvisorWidget/>` → `<Cody/>`（持久）；删非 `/assistant` 的 `setMode('widget')` 旧逻辑，改为不干预 form（Cody 自管）。
- `top-navbar.tsx`：删 `<AdvisorIcon/>`（line 81）与 import（Cody 的 inline 栖木接管，固定overlay 锚 navbar 左区）。
- `app/(dashboard)/assistant/page.tsx`：瘦身为深链入口——`useEffect` `setForm('fullscreen')` + `loadConversations`，渲染占位（Cody overlay 覆盖）；旧 sidebar/welcome 逻辑迁入 Cody 的 fullscreen 形态。

## 实施切片（垂直切片，逐片可验）

- **S1 tracer bullet**：`Cody.tsx`+`CodyParrot.tsx` 落地，四形态+drag+flying+单一持久 shell，接真 store/SSE，layout 挂载、navbar 删图标、`/assistant` 设 fullscreen。fullscreen 暂不含历史侧栏（标记 parity gap）。复用 ChatInput/Message/Streaming。→ 真机发消息见流式回复 + 无残影。
- **S2 fullscreen 历史侧栏**：迁 `/assistant` sidebar（历史/新会话/删除）入 Cody fullscreen，达成旧页功能 parity。
- **S3 窄屏底部 sheet**（<768px）：`floating` 退化为全宽底部 sheet，禁自由拖拽。
- **S4 i18n**：新增文案 en/zh 入 `lib/i18n.tsx`。
- **S5 position 持久 + 视口 clamp** 收尾；删 `app/cody-spike/` spike 路由 + `advisor-widget.tsx`/`advisor-icon.tsx` 退场。
- **F（follow-up，非本任务）**：派 codex 设计丰富鹦鹉动作集，Claude 把关。

## 兼容性 / 回滚

- 后端零改，`/advisor/*` 与 store SSE 逻辑原样；回滚=恢复 `<AdvisorWidget/>`+`<AdvisorIcon/>` 挂载、还原 store 字段。
- persist key `advisor-storage` 复用；form 字段为新增，旧持久值 `mode` 失效自然忽略（默认 inline）。

## 验证方案

- 逐切片 `next dev` + puppeteer 抓帧（形态切换、回收无残影）+ 真机真后端发消息（症状级流式）。
- 收尾 `next build` 通过、无旧 advisor import 残留。
