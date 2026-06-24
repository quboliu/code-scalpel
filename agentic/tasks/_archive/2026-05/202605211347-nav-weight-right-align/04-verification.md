# 部署与验证

## 文档信息

- Task ID: 202605211347-nav-weight-right-align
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

- `screenshots/local-home-nav-weight-right-3002.png`
- `screenshots/local-codesets-nav-weight-right-3002.png`
- `research/local-nav-weight-right-verification.json`

验证结果:

- 首页品牌: 18px / 28px / 700。
- 首页菜单: 16px / 24px / 600。
- Dashboard 品牌: 18px / 28px / 700。
- Dashboard 第一个菜单项: 16px / 24px / 600。
- Dashboard 菜单组 class: `hidden items-center gap-0.5 lg:ml-8 lg:flex xl:ml-64 2xl:ml-72`。
- Dashboard 菜单组在 1440px 下 x 坐标从上一版约 237.55px 提升到约 488.36px。
- Dashboard 菜单组右边界约 1229.52px，右侧语言和用户区仍正常显示。

## 路由存活验证

- `curl -I http://127.0.0.1:3002/`: 200。
- `curl -I http://127.0.0.1:3002/codesets`: 200。

## 已知限制

- 本次没有新增真实搜索框，因此不是逐像素复制 Hugging Face 的“搜索框占位”结构；当前用响应式左边距形成类似的菜单靠右效果。

