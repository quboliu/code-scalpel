# 方案设计

## 文档信息

- Task ID: 202605241306-cn-nav-font-implementation
- 日期: 2026-05-24

## 候选方案对比

方案一：仅调整字号和行高，不引入中文字体。

- 优点：无新增字体资源。
- 缺点：中文 fallback 仍不可控，跨平台不稳定，不能解决根因。

方案二：全站 `font-sans` 改为 `Noto Sans SC` 优先。

- 优点：全站中文统一。
- 缺点：影响范围大，卡片、正文、按钮和表单都需要视觉回归；本次用户反馈集中在顶部导航。

方案三：引入 `Noto Sans SC`，仅顶部导航使用专用字体 token 和规格。

- 优点：精准解决用户反馈区域；保留英文 `Source Sans Pro`；风险和回归范围小。
- 缺点：需要新增字体依赖和局部 token。

## 最终方案与选择理由

采用方案三。顶部导航是高频品牌区域，局部使用 `Noto Sans SC` 能稳定中文显示，同时不扩大影响到全站其它 UI。仅引入 400、500、600 三个字重，兼顾资源体积和显示质量。

## 变更点清单

- 安装 `@fontsource/noto-sans-sc`。
- `web/app/src/app/layout.tsx`
  - 引入 `@fontsource/noto-sans-sc/400.css`
  - 引入 `@fontsource/noto-sans-sc/500.css`
  - 引入 `@fontsource/noto-sans-sc/600.css`
- `web/app/src/app/globals.css`
  - 新增 `--font-nav` 字体变量。
- `web/app/src/components/layout/top-navbar.tsx`
  - 导航 link 使用 `font-[var(--font-nav)] text-sm font-medium leading-5 tracking-normal`。
- `web/app/package.json`、`web/app/package-lock.json`
  - 新增字体依赖。

## 接口、数据结构、配置变更

- 接口：无。
- 数据结构：无。
- 配置：新增前端 npm 依赖。

## 兼容性影响

- 顶部导航英文仍优先使用 `Source Sans Pro`。
- 顶部导航中文优先使用 `Noto Sans SC`。
- 非导航区域继续使用现有全局字体栈。

## 回滚方案

- 回滚本次 commit。
- 或移除 `@fontsource/noto-sans-sc` 引入、恢复导航 class 为 `text-[15px] font-medium leading-6`。

## 验证方案

- `npm run build`
- Docker 重建并重启 frontend。
- Puppeteer 访问 `/skills`，读取导航 `SKILL集` computed style。
- 保存 `/skills` 截图作为视觉证据。
- 检查 frontend 容器状态和用户地址 HTTP 200。
