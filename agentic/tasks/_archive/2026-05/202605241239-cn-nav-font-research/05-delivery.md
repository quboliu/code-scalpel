# 交付总结与闭环

## 文档信息

- Task ID: 202605241239-cn-nav-font-research
- 日期: 2026-05-24
- 任务类型: 字体调研与方案设计

## 任务目标

针对用户截图 `PixPin_2026-05-25_00-38-10.png` 中圈出的顶部导航中文字体不协调问题，调研适合 Code Scalpel 当前 HuggingFace 风格的中文字体、字号、字重和实施方案。本轮只做分析与方案，不修改代码。

## 关键发现

### 当前状态

- 顶部导航代码位于 `web/app/src/components/layout/top-navbar.tsx`。
- 当前导航文字规格为 `text-[15px] font-medium leading-6`，即：
  - 字号：15px
  - 字重：500
  - 行高：24px
  - letter spacing：normal
- 全局 `body` 字体栈以 `Source Sans Pro` 开头，但该字体不覆盖中文。
- 中文实际依赖系统 fallback，可能落到 `PingFang SC`、`Microsoft YaHei`、系统 `Noto Sans CJK` 或浏览器默认字体。
- 当前项目只安装了 `@fontsource/source-sans-pro` 和 `@fontsource/maple-mono`，没有显式中文 UI 字体包。

### 不协调原因

1. 中文字体不可控：`Source Sans Pro` 只负责拉丁字符，中文由系统决定，导致跨平台视觉不稳定。
2. 字重偏硬：中文短词在 500 字重下比英文 `Tack` 更显重，尤其在白底轻边框导航中显得抢眼。
3. 行高偏松：15px 字号配 24px 行高，在顶部导航这种紧凑工具区里略高。
4. 中文 fallback 顺序靠后：`Noto Sans SC` 在字体栈里存在，但既未加载，也排在多个系统字体之后。

## 多代理意见

### Claude 视觉视角

- 推荐候选：
  - `Noto Sans SC`
  - `Source Han Sans SC`
  - `HarmonyOS Sans SC`
- 最终推荐 `Noto Sans SC`。
- 推荐导航规格：
  - 字号：14px
  - 字重：500
  - 行高：20px
  - letter spacing：0
- 理由：`Noto Sans SC` 中性、干净、工程感强，适合当前 HuggingFace 式白底、轻边框、低饱和灰阶的产品工具界面。

### agy 实现视角

- 当前导航实际为 `15px / 500 / 24px`。
- 推荐最小实现：
  - 安装 `@fontsource/noto-sans-sc`
  - 引入 `400 / 500 / 600` 三个字重
  - 将 `"Noto Sans SC"` 放在中文 fallback 前面
- 风险：
  - 中文字体包体较大，不建议全量字重。
  - 若只引入 400/600，浏览器会合成 500，效果不稳定。
  - 不建议使用 Google Fonts `@import` 加载中文字体，当前项目更适合沿用 `@fontsource`。

## 最终推荐方案

### 字体

采用：

```css
"Source Sans Pro", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif
```

含义：

- 英文继续使用 `Source Sans Pro`，保持现有品牌气质。
- 中文优先使用显式加载的 `Noto Sans SC`。
- 系统中文字体作为 fallback。

### 顶部导航规格

```css
font-size: 14px;
font-weight: 500;
line-height: 20px;
letter-spacing: 0;
```

Tailwind 可表达为：

```tsx
text-sm font-medium leading-5 tracking-normal
```

### 推荐实施范围

优先只改顶部导航，不立即全站替换。

原因：

- 用户反馈集中在顶部导航。
- 全站替换中文字体会影响卡片标题、正文、按钮、表单等大量界面，需要更大范围视觉回归。
- 顶部导航是高频、强品牌区域，先做局部字体 token 更稳。

## 建议实施步骤

1. 安装 `@fontsource/noto-sans-sc`。
2. 在 `web/app/src/app/layout.tsx` 引入：

```ts
import '@fontsource/noto-sans-sc/400.css'
import '@fontsource/noto-sans-sc/500.css'
import '@fontsource/noto-sans-sc/600.css'
```

3. 在 `globals.css` 或 Tailwind token 中新增顶部导航中文字体变量，例如：

```css
:root {
  --font-nav: "Source Sans Pro", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", ui-sans-serif, system-ui, sans-serif;
}
```

4. 在 `TopNavbar` 的导航 link 上使用：

```tsx
font-[var(--font-nav)] text-sm font-medium leading-5 tracking-normal
```

5. 如果视觉仍偏重，可把导航中文字重试到 450；但 CSS 常规字体包不一定支持 450，建议先用 500。

## 验证方案

### DOM / computed style

用浏览器验证顶部导航 `代码` 或 `SKILL集`：

- `font-family` 包含 `Noto Sans SC`
- `font-size` 为 `14px`
- `font-weight` 为 `500`
- `line-height` 为 `20px`
- `letter-spacing` 为 `0px`

### 截图验证

使用同一路由 `/skills`、同一缩放比例、同一宽度截图，对比：

- 中文导航与英文 `Tack` 的视觉重量是否接近。
- active 胶囊内 `SKILL集` 是否不再显得粗硬。
- 图标与文字基线是否更协调。
- 右侧语言切换和用户入口是否仍然对齐。

### 性能验证

- Network 面板确认只加载 `Noto Sans SC` 的 400、500、600。
- 构建产物检查字体资源没有引入全量字重。

## 结论

推荐采用 `Noto Sans SC` 作为顶部导航中文 UI 字体，并将导航规格从当前 `15px / 500 / 24px` 调整为 `14px / 500 / 20px`。这套方案兼顾 HuggingFace 风格的轻量感、中文可读性和实现可控性，是当前最稳妥的下一步。

