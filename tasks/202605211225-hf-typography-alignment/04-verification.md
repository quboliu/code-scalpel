# 部署与验证

## 文档信息

- Task ID: 202605211225-hf-typography-alignment
- 日期: 2026-05-21
- 任务级别: A 级

## 构建验证

- 执行 `npm run build`。
- 结果: 通过，Next.js 生产构建成功生成 29 个页面。

## 预览部署

- 清理 3002 旧 dev server。
- 清理 `web/app/.next`，避免生产构建与 dev server 共用缓存导致 chunk 不一致。
- 执行 `npm run dev -- -H 0.0.0.0 -p 3002`。
- 结果: 3002 已启动，访问地址为 `http://192.168.67.3:3002`。

## 浏览器验证

### Hugging Face 调研验证

已用 Chromium 截图并读取 computed style:

- `screenshots/hf-home.png`
- `screenshots/hf-models.png`
- `screenshots/hf-datasets.png`
- `screenshots/hf-docs.png`
- `screenshots/hf-home-nav-refinement.png`
- `research/hf-typography.json`
- `research/hf-home-nav-refinement.json`

关键结论:

- Hugging Face 使用 `Source Sans Pro` 字体栈。
- 首页顶栏链接为 16px / 24px / 400 / black / normal letter-spacing。
- 首页 H1 为 48px / 48px / 700。
- Models 与 Datasets 列表页标题和条目整体更轻、更清爽。

### 本地 3002 验证

已用 Chromium 访问本地 3002 并截图:

- `screenshots/local-home-nav-refined-3002-v2.png`
- `screenshots/local-codesets-nav-refined-3002-v2.png`
- `research/local-nav-refinement-verification-v2.json`

浏览器 computed style 结果:

- 首页 body: `Source Sans Pro`，16px / 24px / 400。
- 首页品牌 `Code Scalpel`: 18px / 28px / 600。
- 首页顶级菜单: 16px / 24px / 500。
- 登录后 Codesets 顶栏品牌 `Code Scalpel`: 18px / 28px / 600。
- 登录后 Codesets 当前菜单 `Codesets`: 16px / 24px / 600。
- Codesets 页面标题 `Projects`: 18px / 28px / 400。

## 前后端联通验证

浏览器登录本地预填账号后进入 `/codesets`:

- `http://localhost:8080/api/v1/auth/login`: 200。
- `http://localhost:8080/api/v1/auth/me`: 200。
- `http://localhost:8080/api/v1/projects`: 200。
- 页面显示默认示例项目 `gin (default sample)`。

## 已知告警

- `npm install @fontsource/source-sans-pro` 后 npm audit 仍报告既有依赖告警，未在本任务中处理。
- Next dev server 提示跨源开发访问未来需要 `allowedDevOrigins` 配置；这是开发模式告警，不影响本次 3002 验证。

