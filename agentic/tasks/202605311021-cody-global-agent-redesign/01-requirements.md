# 01 需求分析 —— 全局智能体重设计为吉祥物 Cody

- **task-id**: 202605311021-cody-global-agent-redesign
- **分级**: A 级（多文件功能开发 + 前端交互重构；后端不动）
- **前置**: 设计经 `/grill-with-docs` 敲定，已落 `CONTEXT.md`（Cody / 栖木 / 伴随对话框）与 `docs/adr/0009`；丝滑 spike（`web/app/src/app/cody-spike/`）已验证架构并经用户确认效果。

## 背景

当前全局助手是「navbar 内嵌 Sparkles 图标 + 固定位不可拖的不透明 widget + 独立全屏页 `/assistant`」三件套（`advisor-*`）。交互平淡、无吉祥物、不可拖、无快捷键。要重设计为吉祥物 **Cody**（虎皮鹦鹉）：栖在左上角栖木，快捷键/点击「出仓」飞到屏幕正中呈居中横条输入条（仿 ChatGPT Mac app 唤出），打字后向下展开成会话；非模态半透明、可拖、可全屏；回收飞回栖木。

## 目标

1. 全局常驻 Cody，四形态状态机 `inline / bar / panel / fullscreen`，由**单一持久组件**驱动（不卸载、无 layoutId、无残影——见 ADR0009 已修复项）。
2. 默认唤出飞到**屏幕正中**呈横条输入条；Enter/提交后向下展开为会话面板。
3. Cody 鹦鹉栖在形态上当伴随角色 + 拖动把手，承载 idle/thinking/has-response/flying 动画。
4. 非模态半透明、可随意拖动（记位置 + 视口内 clamp）、可全屏（同组件内变形、不走真路由）。
5. 快捷键 `Ctrl+`` ` 切换唤出/回收；`Esc` 聚焦时回收。
6. 回收=最小化（会话保留）。
7. 窄屏（<768px）退化为底部 sheet。
8. **复用**后端 `/advisor/*` SSE 链路与 `ChatInput/ChatMessage/StreamingMessage`，不改后端。

## 非目标

- 不改后端 `pkg/api/advisor`、`pkg/agent/advisor*`、`internal/models/advisor`。
- 不在本任务做「丰富有活力的鹦鹉动作集」——SVG 占位级 idle 动画即可，**rich 动作设计登记为 follow-up 派 codex 专做**（ADR0009 待办 2）。
- 不引入 Rive（预留升级槽）。

## 用户故事

- 作为用户，我按 `Ctrl+`` ` ，Cody 展翅从左上角飞到屏幕正中弹出一个输入条，我直接打字提问，回车后它向下展开成完整对话——全程页面其余部分照常可操作。
- 作为用户，我把 Cody 拖到顺手的位置，它记住；我叉掉它飞回栖木，会话还在，下次接着聊。

## 输入输出

- 输入：点击栖木 / `Ctrl+`` ` / `Esc` / 拖拽 / Enter 提交 / 全屏按钮 / 访问 `/assistant`。
- 输出：Cody 形态切换动画 + 复用 SSE 的流式对话。

## 影响范围

- 前端：新增 `components/cody/*`；改 `app/(dashboard)/layout.tsx`、`components/layout/top-navbar.tsx`、`app/(dashboard)/assistant/page.tsx`、`stores/useAdvisorStore.ts`、i18n；退场 `components/advisor/advisor-widget.tsx`、`advisor-icon.tsx`。
- 复用：`components/advisor/chat-input|chat-message|streaming-message`、`lib/api.ts` 的 `api.advisor.*`。
- 后端：无。

## 约束

- 丝滑红线（ADR0009）：拖拽走 motionValue、仅 dragEnd 落位；动画优先 transform/opacity；单一持久 shell 防残影。
- 文档/commit 中文；commit footer `task: 202605311021-cody-global-agent-redesign`。
- spike 是一次性原型，正式实现另起 `components/cody/`，可借鉴但不直接搬运到生产路径残留 `cody-spike` 路由（实现完成后删除该 spike 路由）。

## 风险

- 单一持久 shell + 全屏变形 + 拖拽三者叠加的边界（已在 spike 验证可行）。
- 栖木锚点与 navbar 视觉对齐（像素级微调）。
- 全屏形态需补回旧 `/assistant` 的会话历史侧栏，避免功能退化。

## 验收

- 四形态切换丝滑、无巨型鹦鹉残影（puppeteer 抓帧 + 用户真机确认）。
- 真实后端流式对话在 Cody 内可用（症状级：真发消息见流式回复）。
- `Ctrl+`` ` / `Esc` / 拖拽 / 全屏 / `/assistant` 深链均生效。
- 旧 advisor widget/icon 退场无残留、无 import 报错；`next build` 通过。
