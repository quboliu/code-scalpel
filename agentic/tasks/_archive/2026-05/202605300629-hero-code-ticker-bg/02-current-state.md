# 02 现状分析

## hero 区结构

`web/app/src/app/page.tsx`：

- `<main className="min-h-screen bg-[#fbfbf8] text-[#151714]">`（浅色奶白底）
- hero：`<section className="relative overflow-hidden border-b border-black/[0.06]">`（L63）
  - 已 `relative overflow-hidden`，天然适合在内部加 `absolute inset-0` 背景层。
  - 内部 grid 容器 `min-h-[720px] lg:min-h-[760px]`。
  - 左栏文本 `relative z-10`，右栏预览卡 `relative`。
- 结论：在 `<section>` 内、grid 容器之前插入 `z-0` 背景层即可被 `z-10` 内容压住。

## 样式 / keyframes 约定

`web/app/src/app/globals.css`：

- 既有 keyframes 集中在 L401-422（`fadeSlideIn` / `slideUpDrawer` / `accentPulse`），
  对应 `.animate-*` 工具类。新 keyframes 追加到 L422 之后、`@layer utilities`（L425）之前。
- Tailwind v3.4.17（`@tailwind` 指令，非 v4）。
- 暗色：`darkMode: ['class', '[data-theme="dark-luxury"]']` → 用 `.dark` 前缀覆盖。

## 字体

- `layout.tsx` 引入 `@fontsource/maple-mono`；`tailwind.config.js` 定义 `font-mono` 字体栈
  （Maple Mono 优先）。无 `--font-mono` CSS 变量 → 组件直接用 `font-mono` 类。

## 既有装饰模式

- `src/components/` 暂无独立装饰背景组件；hero 右栏卡内有 `absolute` 圆形 + dashed SVG
  作为局部装饰。新组件作为首个「全屏滚动背景」装饰，放 `src/components/decor/`。
