# 部署与验证

## 文档信息

- Task ID: 202605211250-hf-nav-position-font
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

## Hugging Face 调研验证

已用 Chromium 访问并截图:

- `screenshots/hf-home-nav.png`
- `screenshots/hf-spaces-nav.png`
- `research/hf-nav-position-font.json`

关键证据:

- Hugging Face 首页和 Spaces 顶栏品牌、导航字体均为 16px / 24px / 400。
- 文字颜色为黑色，letter-spacing 为 normal。
- 品牌链接右 margin 为 24px，导航链接左右 padding 为 8px。

## 本地浏览器验证

已用 Chromium 访问:

- `http://127.0.0.1:3002/`
- 登录本地预填账号后访问 `http://127.0.0.1:3002/codesets`

产物:

- `screenshots/local-home-nav-hf-font-3002.png`
- `screenshots/local-codesets-nav-hf-font-3002.png`
- `research/local-nav-position-font-verification.json`

computed style 结果:

- 首页 `Code Scalpel`: 16px / 24px / 400。
- 首页第一个菜单 `Codesets`: 16px / 24px / 400。
- Dashboard `Code Scalpel`: 16px / 24px / 400。
- Dashboard 顶级菜单 `Codesets`: 16px / 24px / 400。
- Dashboard 菜单组 `margin-left`: 20px。

## 全局作用域验证

代码层面确认:

- `web/app/src/app/(dashboard)/layout.tsx` 使用 `ImmersiveLayout`。
- `web/app/src/components/layout/immersive-mode.tsx` 在非沉浸模式下统一渲染 `TopNavbar`。
- `TopNavbar` 是“代码集、文档集、图表集、SKILL 集、Agent 工作台、任务中心、绘图”这组顶级菜单的唯一实现位置。

浏览器抽样访问以下 dashboard 路由:

- `/codesets`
- `/doc-collections`
- `/diagram-sets`
- `/skills`
- `/agent-workbench`
- `/tasks`
- `/draw`

产物:

- `research/global-nav-scope-verification.json`

结果:

- 每个路由的 `Code Scalpel` 均为 16px / 24px / 400。
- 每个路由的菜单组均为 16px / 24px / 400。
- 每个路由的菜单组 `margin-left` 均为 20px。

## 前后端联通验证

浏览器登录后进入 `/codesets`，请求结果:

- `http://localhost:8080/api/v1/auth/login`: 200。
- `http://localhost:8080/api/v1/auth/me`: 200。
- `http://localhost:8080/api/v1/projects`: 200。

页面成功显示默认示例项目。

## 路由存活验证

- `curl -I http://127.0.0.1:3002/`: 200。
- `curl -I http://127.0.0.1:3002/codesets`: 200。

## 已知告警

- Next dev server 在跨源访问时仍提示未来版本需要配置 `allowedDevOrigins`，这是开发模式告警，不影响本次验证。
