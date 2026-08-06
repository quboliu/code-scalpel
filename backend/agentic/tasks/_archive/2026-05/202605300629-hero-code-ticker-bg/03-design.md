# 03 方案设计

## 候选方案

- A. 内联 `<style>` + 组件内 keyframes：自包含但与项目「keyframes 集中 globals.css」约定不符。
- B.（选）keyframes 入 globals.css + 组件读 `font-mono`，每行 duration 走 inline style 错峰。
  契合项目约定，暗色变体用 `.dark` CSS 选择器，复杂 radial gradient 放 CSS 类避免 Tailwind
  arbitrary value 转义逗号的痛点。

## 最终方案（B）

### globals.css（追加于 L422 后）

```css
@keyframes codeTickerLeft  { from { transform: translateX(0);    } to { transform: translateX(-50%); } }
@keyframes codeTickerRight { from { transform: translateX(-50%); } to { transform: translateX(0);    } }

.code-ticker-row { white-space: nowrap; overflow: hidden;
  font-size: 11px; letter-spacing: 0.05em; line-height: 18px;
  color: rgba(40,60,140,0.075); }
.dark .code-ticker-row { color: rgba(160,185,255,0.07); }
.code-ticker-row > span { display: inline-block; will-change: transform;
  animation-timing-function: linear; animation-iteration-count: infinite; }

.code-ticker-fade { background: radial-gradient(ellipse 90% 70% at 50% 45%,
  #fbfbf8 0%, rgba(251,251,248,0.6) 45%, rgba(251,251,248,0) 68%); }
.dark .code-ticker-fade { background: radial-gradient(ellipse 90% 70% at 50% 45%,
  #0a0a0a 0%, rgba(10,10,10,0.6) 45%, rgba(10,10,10,0) 68%); }

@media (prefers-reduced-motion: reduce) {
  .code-ticker-row > span { animation: none !important; }
}
```

### 组件 `src/components/decor/code-ticker-background.tsx`

- `'use client'` 非必需（纯展示），但用 inline style 计算 duration，保持 server component 即可。
- 14 行主题各异的符号串（运算符 / import / SQL / 基建 / 类型 / VCS / Go / HTTP / 异常 /
  OOP / React hooks / AST / Cypher / 注释标签）。
- 为铺满 720-760px 高度，将 14 行 tile ~3 次（≈42 行 × 18px ≈ 756px），方向 / 速度按绝对行号算。
- 每行：`duration = 30 + index * 2.8`s；偶行 `codeTickerLeft`、奇行 `codeTickerRight`。
- 无缝循环：每行 span 内放 **两份等宽内容**（`half + half`，half 用 nbsp+中点分隔的重复串，
  含尾分隔），`translateX(-50%)` 恰好平移一份宽度 → 无缝。half 宽 > 容器宽，杜绝露边。
- 容器：`absolute inset-0 overflow-hidden pointer-events-none select-none`，
  内层 `flex flex-col justify-center` 居中行块；`font-mono` 加在行上；`aria-hidden`。

### page.tsx 接线

hero `<section>` 内、grid 容器前插入：

```jsx
<CodeTickerBackground />
<div className="code-ticker-fade pointer-events-none absolute inset-0" aria-hidden="true" />
```

二者默认 z（auto），grid 内容 `z-10` 压在其上。遮罩在 DOM 上后于 ticker → 盖住中心代码。

## 兼容性 / 回滚

- 纯新增层，不改既有 DOM / 文案；回滚即删组件引用 + 两段 CSS + 组件文件。

## 验证方案

- `ops/rebuild.sh frontend` 重建（不碰 DB）→ `curl /` 200 → 无头 Chromium 截图症状级验收。
