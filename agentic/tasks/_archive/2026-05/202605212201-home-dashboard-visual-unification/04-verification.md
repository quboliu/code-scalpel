# 部署与验证

## 文档信息

- Task ID: 202605212201-home-dashboard-visual-unification
- 日期: 2026-05-21
- 任务级别: A 级

## 构建验证

- 执行 `npm run build`。
- 结果: 通过，Next.js 生产构建成功。

## 预览部署

- 停止旧 3002 dev server。
- 清理 `web/app/.next`。
- 执行 `npm run dev -- -H 0.0.0.0 -p 3002`。
- 结果: 3002 已启动，地址为 `http://192.168.67.3:3002`。

## 浏览器验证

已用 Chromium 访问并截图:

- `screenshots/home-baseline-3002.png`
- `screenshots/codesets-en-unified-3002.png`
- `screenshots/codesets-zh-unified-3002.png`
- `research/visual-unification-verification.json`

## 样式验证结果

首页:

- 根容器背景: `rgb(251, 251, 248)`，对应 `#fbfbf8`。
- 顶栏背景: `rgba(251, 251, 248, 0.9)`。
- 品牌: 18px / 28px / 700。
- 菜单: 16px / 24px / 600。

Codesets 英文模式:

- Dashboard 根容器背景: `rgb(251, 251, 248)`，已对齐首页。
- Dashboard 顶栏背景: `rgba(251, 251, 248, 0.9)`，已对齐首页。
- 品牌: 18px / 28px / 700。
- 第一个菜单项: 16px / 24px / 600。

Codesets 中文模式:

- Dashboard 根容器背景: `rgb(251, 251, 248)`。
- Dashboard 顶栏背景: `rgba(251, 251, 248, 0.9)`。
- 品牌: 18px / 28px / 700。
- 第一个菜单项“代码集”: 16px / 24px / 600。
- 1440px 宽度下顶栏菜单可读，无明显溢出。

## 路由存活验证

- `curl -I http://127.0.0.1:3002/`: 200。
- `curl -I http://127.0.0.1:3002/codesets`: 200。

## 已知限制

- 本次只统一全局页面底色和顶栏字体/背景，不逐页重构业务卡片内部样式。

