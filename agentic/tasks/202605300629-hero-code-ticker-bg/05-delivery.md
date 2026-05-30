# 05 交付总结与闭环

## 变更说明

为首页 hero 区新增「滚动代码符号」装饰背景，营造代码 / 图谱平台氛围，且不干扰主内容阅读。

### 新增 / 改动

- 新增 `web/app/src/components/decor/code-ticker-background.tsx`：14 行主题各异的代码符号串
  （运算符 / import / SQL / 基建 / 类型 / VCS / Go / HTTP / 异常 / OOP / React hooks /
  AST / Cypher / 注释标签），tile 3 次 ≈ 42 行铺满 hero 高度；偶行左滚、奇行右滚（视差），
  各行 `duration = 30 + i * 2.8`s 错峰；每行 span 内放两份等宽内容，`translateX(-50%)` 无缝循环。
- `web/app/src/app/globals.css`：新增 `codeTickerLeft` / `codeTickerRight` keyframes、
  `.code-ticker-row`（11px / mono / letter-spacing 0.05em / 极淡蓝调，暗色变体）、
  `.code-ticker-fade`（中心渐隐 radial gradient，浅 / 暗双版）、`prefers-reduced-motion` 停动画。
- `web/app/src/app/page.tsx`：hero `<section>` 内挂载 `<CodeTickerBackground />` + 渐隐遮罩；
  grid 内容容器加 `relative z-10` 压在装饰层之上。

### 技术取舍

- 纯 CSS `transform: translateX()` 动画 + `will-change`，零 JS 运行时开销、GPU 加速；
  不引入 Canvas / WebGL / 动画库。
- keyframes 集中入 globals.css（契合项目约定）；复杂 radial gradient 放 CSS 类避免 Tailwind
  arbitrary value 逗号转义痛点；暗色走项目 `.dark` class 策略。

## 闭环验收

- ✅ `next build` 通过；容器热替换；`curl /` 200。
- ✅ SSR HTML 含 ticker 内容（无缝循环双份结构成立）。
- ✅ 无头截图：主内容干净可点击；放大边角见极淡多主题滚动代码、向中心渐隐。
- ✅ 已部署到 192.168.67.3:3000。

## 已完成项 / 未完成项

- ✅ 全部需求项落地（滚动 / 反向视差 / 错峰速度 / 极淡配色 / 中心渐隐 / 纯 CSS / 不可交互）。
- 无未完成项。

## 备注

- 极淡（opacity 0.075）为设计意图「barely visible」，静态截图需放大边角才明显，非缺陷。
- 回滚：删组件引用 + 两段 CSS + 组件文件即可，无 DOM / 文案副作用。
