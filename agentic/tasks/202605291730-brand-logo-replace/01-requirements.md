# 01 需求分析 — 全站品牌 logo 替换 + 放弃中文名

## 背景

用户提供了一套新的品牌设计稿（Concept B3「刀锋字首 + 图谱脉络」）：金色书法标
（一根手术针起笔，流转成手写曲线，串起金/青/白/黑四颗珠），含主标金色版、白底圆角
App Icon 版、黑白单色版三件套（原始 PNG 已放 `~/WorkSpace/DataVolume/pics/`）。

## 目标

1. 用新 logo 替换全站旧 logo（旧 logo 是「渐变刀片 + 三彩点」的 32×32 内联 SVG）。
   **所有地方都要替换**：navbar 品牌标、favicon、apple-touch-icon。
2. 放弃中文品牌名（原设计稿里的「码脉」太直白）。最终品牌只保留英文 **Code Scalpel**，
   不引入任何中文名。

## 非目标

- 不改英文品牌名「Code Scalpel」（navbar 文字、title、i18n、grafana 等全部保持）
- 不重做配色 token / 不动 HF 视觉提案那条线（本任务只换 logo 图形）

## 输入输出

- 输入：`~/WorkSpace/DataVolume/pics/` 下三张设计稿 PNG（米底位图，非透明/矢量）
- 输出：`web/app/public/` 下新位图资产 + 接线改动

## 影响范围

- `web/app/src/components/layout/logo.tsx`（navbar 品牌标组件）
- `web/app/src/app/layout.tsx`（favicon metadata）
- `web/app/public/`（favicon / app icon 资产）

## 约束与已知限制

- 用户提供的是**米底位图截图**，非透明 PNG / 矢量 SVG。需抠底处理，且小尺寸
  （16–28px favicon/navbar）下这套精致书法标先天偏淡，存在质量上限。
- 拿到原始透明/矢量件后，同名替换 `public/brand-icon.png` 等即可，无需改代码。

## 验收

- navbar 左上、浏览器标签页 favicon、iOS 添加到主屏图标均显示新 logo，旧刀片图标消失
- 全站无残留旧 `favicon.svg` 引用
- 品牌文字仍为「Code Scalpel」，无「码脉」等中文名
