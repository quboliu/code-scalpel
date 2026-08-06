---
status: accepted
---

# Cody（全局 AI 智能体）的动画与悬浮架构

## 决策

全局 AI 智能体重设计为吉祥物 **Cody**（虎皮鹦鹉）：栖在左上角 navbar 位的「栖木」上，点击「出仓」飞出一个**非模态、半透明、可拖动**的伴随对话框，叉掉后「归仓」飞回。围绕「动画必须非常丝滑」这一硬指标，经 Claude × Codex 合议，定下以下架构：

2026-06-28 UI 修订：codeset 等密集工作面允许 Cody 使用右侧 **side_panel** 形态，保留侧边栏阅读/问答体验；这不新增 QA agent，也不恢复旧 Advisor，而是 Cody 同一状态机的嵌入式形态。全局默认仍可用 `floating` Companion panel。若 side_panel 与 Code Annotation 共用同一右栏外壳，二者也只是 sibling tabs；Cody 消息流不得和代码批注流合并。

1. **动画底座 = `motion`（framer-motion）**：引入为新依赖，承担飞行路径、拖拽、进出场（`AnimatePresence`）、飞向全屏的布局变形。当前仓库零动画库（仅 Tailwind keyframes），不足以表达这套交互。
2. **Cody 是常驻全局 client 组件**：挂在 `app/(dashboard)/layout.tsx`（或更上层）下，**不随路由卸载**；`inline（栖木）/ floating（悬浮框）/ side_panel（工作面右栏）/ fullscreen（全屏）`四种形态由**组件内状态机**驱动的 `motion` 动画切换，**全屏不走真路由跳转**。`/assistant` URL 保留作深链入口——命中时把 Cody 直接设为 fullscreen 态，而非页面 push。
3. **角色资产 SVG 先行，预留 Rive 升级槽**：v1 用手画 / AI 生成的 SVG + `motion` 实现鹦鹉的 idle / thinking / has-response / 飞行动画。**角色本体组件与交互编排层（motion 的拖拽/飞行/全屏）解耦**，以后换 Rive 状态机只动角色那一个组件，harness 不改。
4. **「丝滑」工程红线**（写进实现约束）：
   - 拖拽位置走 `motionValue` / `useSpring`，**绝不每帧 `setState`**；**只在 `onDragEnd` 写回 zustand**。
   - 只对 `transform` + `opacity` 做动画，不动 `width / top / left`，避免重排掉帧。
   - 半透明那层的 `backdrop-filter` 模糊半径保持克制，控制合成开销。

## 为什么

- **motion 而非纯 CSS**：出仓/归仓的 spring 手感、拖拽物理与约束、进出场编排、飞向全屏的连续变形，用纯 Tailwind keyframes 要手写大量 pointer 数学与 mount 管理，易碎且更抖；motion 的 `drag` 几乎白送可拖面板，spring 给「机器人出仓」的生命感，是 React 生态最少胶水的选择。
- **常驻全局组件而非路由级全屏**：Next App Router 路由切换会重挂载 segment，`layoutId` 跨路由共享元素**不可靠**，飞向全屏的动画会在跳转瞬间断裂。把 Cody 做成不卸载的全局组件、用状态变体驱动形态，才能保证全屏变形连续丝滑。
- **SVG 先行而非一步到位 Rive**：瓶颈不在代码而在资产——`.riv` 必须在 Rive 编辑器手工创作、AI 无法生成，团队无专职动画师时供应链最慢；且鹦鹉性格在探索期未定，过早锁进工具会拖慢迭代。交互层不关心角色是 SVG 还是 Rive，所以 SVG 先行零阻塞、未来热插替换。
- **拖拽红线**：每帧受控 `setState` 是「丝滑」头号杀手（Codex 列为最担心风险），故强制 motionValue + dragEnd 落库。

## 考虑过的替代方案

- **纯 Tailwind / CSS（不加依赖）**：被否。拖拽要手写 pointer 数学、进出场要手管 mount、飞行路径难编排；这套效果用 CSS 写得苦且易碎，达不到「丝滑」。
- **GSAP**：被否。动画核心很强，但与 React 18 / App Router 生命周期集成需手动缝合（cleanup / 重复注册 / 内存泄漏风险），拖拽与进出场不如 motion 原生。
- **一步到位上 Rive 做角色**：被否（仅作为升级槽保留）。表现力天花板最高，但被 `.riv` 资产供应链卡住，且会形成「Rive 状态机 + React 状态」两套动画系统并行的认知成本；飞行/拖拽/全屏永远仍是 motion 的活，Rive 替代不了。
- **Lottie 做角色**：被否（次选）。接入快、循环动效丰富，但交互分支（thinking / has-response）不够灵活、想要物理反馈要额外拼接，复杂场景 CPU 偏重；仍需 AE 资产产能。
- **全屏走真路由 `/assistant` push + `layoutId` 共享元素**：被否。跨路由重挂载导致飞行动画断裂。

## 后果

- **新增依赖 `motion`**：bundle 中等偏小、可 tree-shake；交互逻辑须在 `'use client'` 组件内，Cody 抽成 client root。
- **SSR / hydration 兜底**：初始位置不能依赖 `window`；SSR 给固定 fallback（如栖木默认位），client 端再 `animate` 到记忆位置。
- **prototype 阶段先打丝滑 spike**：用 motion 搭最小「可拖动 + 出仓/归仓」原型跑真机，验证拖拽不抖、飞行连续，再铺全量。
- **角色组件契约**：角色组件对外只暴露 `state`（idle/thinking/has-response/flying）入参，内部实现（SVG → Rive）可替换，外层 harness 依赖此契约。
- **旧 `advisor-*` 实现退场**：`advisor-widget.tsx`（固定位、不可拖、不透明）与 navbar 内嵌 `advisor-icon.tsx` 由 Cody 体系取代；`useAdvisorStore` 扩展（position、form态机）或重命名为 Cody store，后端 `/advisor/*` SSE 链路不变、原样复用。

## 正式实施待解决（spike v2 暴露，2026-05-31）

spike（`web/app/src/app/cody-spike/`）已验证默认居中横条（仿 ChatGPT Mac app 唤出）+ bar→panel 展开 + 拖拽 + 飞行展翅 + idle 微动作的丝滑可行性。

1. **【已修复 ✅ spike v3】ESC/回收时巨型鹦鹉拖影**。证据图 `~/WorkSpace/DataVolume/pics/PixPin_2026-05-31_22-07-43.png`。
   - **根因**：v2 回收时 640px shell 卸载、40px 栖木挂载、二者共享 `layoutId="cody-shell"`，motion shared-layout 过渡把小元素内容按盒比放大匹配大盒——28px 鹦鹉 ×(640/40≈16)≈450px 巨型残影 + crossfade 透明度 = 大拖影。
   - **修法**：**放弃 perch↔shell 共享 layoutId 做飞行**（v2 采纳的 codex 建议被此图证伪），采用 ADR 正文定的「**常驻单一 shell（永不 unmount、无 layoutId、无 AnimatePresence）**」——一个不卸载的 Cody 元素在 inline/bar/panel/fullscreen 间，position(x/y motionValue) + size(width/height) 全在同一元素上 animate(spring)；mode 变化时命令式 `animate(x, fx)`，drag 直接写同一对 x/y；鹦鹉恒为小尺寸跟随。无第二节点 → 无 crossfade → 无残影。
   - **验证**：puppeteer 抓回收最早帧（30/60/120ms），shell 正常收缩、鹦鹉恒 28px 居中，无巨型残影（对比 bug 图证实修复）。**正式实施沿用此单一持久 shell 架构**。
   - 注意：尺寸变形当前直接动 width/height（非纯 transform，但子元素不失真、无残影）；若日后想纯 transform，需用 `layout` FLIP + 子元素 full `layout` 反缩放，实施时实测权衡。

2. **【仍待正式实施】鹦鹉动作偏机械**。spike 的 idle（bob/blink/preen/sway）是占位级、周期固定、偏呆板。**正式实施时派 codex 专门设计一套丰富有活力的 Cody 动作集**——idle 行为随机化/多变体（理羽、伸展翅膀、转头张望、踱步、打盹）、thinking/has-response 的情绪化反应、飞行起落的预备/缓冲动作等，避免机械重复。纪律：codex 出方案，Claude 把关复核其正确性。
