# 需求分析

## 文档信息

- Task ID: 202605211225-hf-typography-alignment
- 日期: 2026-05-21
- 任务级别: A 级
- 任务类型: 前端字体体系与导航字号对齐

## 需求背景

当前项目整体字体使用 Inter，导航和部分业务页字号偏小、字重偏重，视觉上更像内部后台系统。用户要求深度调研 Hugging Face 的首页、Models、Datasets、Docs 页面字体设计，并第一步先尽量模仿其字体体系和菜单栏字号样式，最后部署到 3002 供验证。

## 目标

- 调研 Hugging Face 关键页面字体 family、字号、字重、行高。
- 将项目全局 sans 字体替换为 Hugging Face 使用的 Source Sans Pro 风格。
- 调整顶部菜单栏字体样式和大小，使其接近 Hugging Face 的 16px / 24px / normal rhythm。
- 根据追加反馈，顶部菜单项需要比当前更黑、更粗；`Code Scalpel` 品牌字需要更大、更粗，但仍参考 Hugging Face 的清爽顶栏气质。
- 调整首页首屏和 Codesets 列表页的关键字号，使第一屏观感更接近 Hugging Face。
- 保留现有布局、路由、业务逻辑和 Logo。
- 完成构建验证，并重启 3002 供用户验证。

## 非目标

- 不逐页重构所有组件布局。
- 不修改后端 API、数据库、Worker 或部署脚本。
- 不改颜色体系和品牌图形。
- 不处理 npm audit 历史依赖告警。

## 输入输出

输入:

- `https://huggingface.co/`
- `https://huggingface.co/models`
- `https://huggingface.co/datasets`
- `https://huggingface.co/docs`
- 当前项目首页、顶栏、Codesets 页面和 Tailwind 字体配置。

输出:

- Hugging Face 页面截图和 computed typography JSON。
- 需求、现状、设计、验证、交付文档。
- 字体依赖和全局字体配置更新。
- 顶栏、首页、Codesets 页关键字号调整。
- 3002 当前源码预览服务。

## 影响范围

- `web/app/package.json`
- `web/app/package-lock.json`
- `web/app/src/app/layout.tsx`
- `web/app/tailwind.config.js`
- `web/app/src/app/globals.css`
- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/app/page.tsx`
- `web/app/src/app/(dashboard)/codesets/page.tsx`
- `web/app/src/lib/i18n.tsx`（承接上一条首页文案改动）

## 约束条件

- 必须先完成分析和方案文档，再修改代码。
- 必须保留 3002 预览可访问。
- 若 3000 仍是旧构建，不在本任务中强行替换。
- 需记录所有命令和截图。

## 风险点

- 替换全局字体会影响所有页面视觉，需要保守调整字重和字号。
- Source Sans Pro 依赖新增会改变 lockfile。
- 运行 dev server 与 production build 共用 `.next`，构建后需要重启 3002。
- 中文环境下 Source Sans Pro 对中文不覆盖，需依赖系统中文字体 fallback，避免中文变丑。

## 验收标准

- Hugging Face 四个页面截图与字体调研结果已落盘。
- 全局 sans 字体栈以 Source Sans Pro 为首选。
- 顶部导航字体接近 16px / 24px，字重更轻。
- 顶级菜单文字比当前更黑粗，品牌名比当前更大更粗，同时不破坏 Hugging Face 式清爽顶栏。
- 首页和 Codesets 页关键文本不再显得过粗或过小。
- `npm run build` 通过。
- 3002 已重启，用户可访问验证。
