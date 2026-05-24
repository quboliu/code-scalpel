# 现状分析

## 文档信息

- Task ID: 202605241306-cn-nav-font-implementation
- 日期: 2026-05-24

## 当前功能实现位置

- 根布局字体引入：`web/app/src/app/layout.tsx`
- 全局字体栈：`web/app/src/app/globals.css`
- Tailwind 字体配置：`web/app/tailwind.config.js`
- 顶部导航：`web/app/src/components/layout/top-navbar.tsx`
- 依赖配置：`web/app/package.json`、`web/app/package-lock.json`

## 当前实现

`layout.tsx` 当前只引入：

- `@fontsource/source-sans-pro` 的 400、600、700
- `@fontsource/maple-mono` 的 400、500、600、700

`TopNavbar` 当前导航 link class：

```tsx
flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[15px] font-medium leading-6 text-black transition-all duration-150
```

实际 computed style：

- `font-family`: `"Source Sans Pro", ui-sans-serif, system-ui, ...`
- `font-size`: `15px`
- `font-weight`: `500`
- `line-height`: `24px`
- `letter-spacing`: `normal`

## 已知问题

- `Source Sans Pro` 不覆盖中文，中文显示由系统 fallback 决定。
- `Noto Sans SC` 虽在字体栈里，但没有安装和加载，且排在系统 fallback 后面。
- 顶部导航中文在 active 胶囊中视觉偏重，与 HuggingFace 风格轻量导航不协调。

## 相关模块、接口、配置、表结构

- 相关模块：Next.js 前端、Tailwind CSS、fontsource 字体依赖。
- 接口：无变更。
- 配置：前端依赖与 CSS 字体变量变更。
- 表结构：无变更。

## 可能受影响上下游

- 顶部导航菜单项视觉。
- 字体资源加载行为。
- Docker frontend 构建产物。

## 现有验证方式

- Puppeteer computed style 可读取导航实际字体。
- 同一宽度截图可对比字体视觉效果。
- `npm run build` 可覆盖类型检查与 Next.js 构建。
