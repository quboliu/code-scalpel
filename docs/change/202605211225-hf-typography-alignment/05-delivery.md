# 交付总结与闭环

## 文档信息

- Task ID: 202605211225-hf-typography-alignment
- 日期: 2026-05-21
- 闭环状态: 已完成

## 任务目标

参考 Hugging Face 首页、Models、Datasets、Docs 的字体设计，把项目字体体系先整体模仿到 Source Sans Pro 风格，并根据追加反馈强化顶级菜单和 `Code Scalpel` 品牌字。

## 变更说明

- 新增 `@fontsource/source-sans-pro`，用本地字体文件替代 Inter。
- 根布局导入 Source Sans Pro 的 400 / 600 / 700 权重。
- Tailwind `fontFamily.sans` 和 `globals.css` 改成 Hugging Face 同款 Source Sans Pro 优先字体栈。
- 移除旧的 15px 与负字距全局覆盖，统一 body 为 16px / 24px / 400 / normal letter-spacing。
- 首页公开顶栏和登录后 dashboard 顶栏同步强化:
  - `Code Scalpel`: 18px / 28px / 600。
  - 顶级菜单: 16px / 24px，普通项 500，当前项 600。
- 首页 H1 收敛到 48px / 48px / 700。
- Codesets 页标题、统计、按钮、搜索框、卡片标题和描述向 Hugging Face 列表页的字号节奏靠拢。
- 保留上一任务已重写的首页 hero 文案。

## 改动文件

- `web/app/package.json`
- `web/app/package-lock.json`
- `web/app/src/app/layout.tsx`
- `web/app/tailwind.config.js`
- `web/app/src/app/globals.css`
- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/app/page.tsx`
- `web/app/src/app/(dashboard)/codesets/page.tsx`
- `web/app/src/lib/i18n.tsx`
- `docs/change/202605211225-hf-typography-alignment/*`

## 配置、接口与数据变更

- 配置变更: 新增前端字体依赖 `@fontsource/source-sans-pro`。
- 接口变更: 无。
- 数据库变更: 无。
- 后端变更: 无。

## 验证证据

- `npm run build` 通过。
- 3002 已重启: `http://192.168.67.3:3002`。
- Chromium 截图和 computed style 已落盘。
- 登录后 `/codesets` 成功请求后端 `auth/login`、`auth/me`、`projects`，并显示默认项目。

## 是否达标

已达标。项目字体栈已切换到 Hugging Face 同款 Source Sans Pro；首页和 dashboard 顶栏的品牌字与顶级菜单已按追加反馈加大、加粗并变黑；前后端联通验证通过。

## 回滚方案

- 移除 `@fontsource/source-sans-pro` 依赖。
- 恢复 `layout.tsx` 的 Inter 配置。
- 恢复 `tailwind.config.js`、`globals.css` 和相关组件字号类名。

## 已知限制

- 本任务只覆盖全局字体、首页、顶栏和 Codesets 关键文本，不代表所有深层业务页面已逐像素对齐 Hugging Face。
- 若要让 3000 展示新效果，需要重启或重新部署 3000 前端服务。

## 上线建议

可发布到当前前端预览环境。生产发布前建议再人工扫一遍长中文菜单和低宽度屏幕。

