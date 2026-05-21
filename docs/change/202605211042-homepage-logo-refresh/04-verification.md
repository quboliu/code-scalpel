# 部署与验证

## 文档信息

- Task ID: 202605211042-homepage-logo-refresh
- 日期: 2026-05-21

## 验证环境

- 当前源码目录: `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/ui-upgrade`
- 前端目录: `web/app`
- 旧运行服务: `http://192.168.67.3:3000`
- 本次源码预览服务: `http://127.0.0.1:3002`
- API 登录验证服务: `http://192.168.67.3:8080/api/v1`

## 构建 / 编译检查

### 初次构建

命令:

```bash
npm run build
```

结果:

- ❌ 失败。
- 原因: 当前 `web/app` 未安装依赖，`next` 命令不存在。
- 失败信息: `sh: 1: next: not found`

### 依赖安装

命令:

```bash
npm ci
```

结果:

- ✅ 成功安装依赖。
- npm 报告 28 个依赖安全告警（10 moderate，18 high）。这是依赖审计结果，不是本次首页代码引入的新告警；本次未执行 `npm audit fix`，避免产生超出范围的依赖升级。

### 最终构建

命令:

```bash
npm run build
```

结果:

- ✅ 通过。
- Next.js 成功完成编译、类型检查、页面数据收集、静态页面生成和构建跟踪。
- `/` 页面构建成功，First Load JS 约 143 kB。

## 浏览器截图验证

### Hugging Face 首页参考

截图:

- `screenshots/huggingface-home.png`

结论:

- 已完成参考观察。Hugging Face 首页采用轻顶栏、强首屏、真实产品状态面板和下方内容露出的结构。本次没有照搬视觉，而是借鉴结构节奏。

### 当前 3000 服务现状

截图:

- `screenshots/current-codesets.png`
- `screenshots/current-codesets-authenticated.png`

结论:

- 未登录访问 `/codesets` 会进入登录页。
- 登录后 `/codesets` 是项目列表页，不适合作为默认首页。

### 3000 旧构建差异

截图:

- `screenshots/new-home.png`
- `screenshots/new-codesets-before-logo-click.png`

结论:

- `http://192.168.67.3:3000` 当前仍运行旧构建，展示旧首页和旧黑底 Logo。
- 在该旧构建上点击 Logo 后路径仍停留在 `/codesets`。
- 这不是本次源码验证失败，而是运行中的 3000 服务尚未重启 / 重新部署。

### 本次源码预览服务

启动命令:

```bash
npm run dev -- -H 0.0.0.0 -p 3002
```

结果:

- ✅ 服务启动成功。
- 预览地址: `http://127.0.0.1:3002`

截图:

- `screenshots/verified-new-home-final-3002.png`
- `screenshots/verified-new-login-3002.png`
- `screenshots/verified-codesets-new-logo-3002.png`
- `screenshots/verified-after-logo-click-home-3002.png`

验证结论:

- ✅ `/` 展示新的正式首页。
- ✅ 新首页首屏保留 Hugging Face 式产品面板感，并在首屏底部露出下一段模块入口。
- ✅ 登录页 Logo 已换成明亮版本，不再是黑底图案。
- ✅ 登录后 `/codesets` 顶栏左上角 Logo 显示新图案。
- ✅ 浏览器实际点击顶栏 Logo 后，`location.pathname` 为 `/`。
- ✅ 已登录状态下首页右上角和首屏 CTA 显示进入工作区语义。

## 单元测试 / 集成测试

- 本次未新增业务逻辑单元测试。
- 未执行后端 Go 测试，因为本次不涉及 Go 后端、API、数据库或 Worker 逻辑。
- 前端构建包含 TypeScript 与 Next 页面检查，已通过。

## 核心场景冒烟

| 场景 | 结果 | 证据 |
| --- | --- | --- |
| 访问 `/` 显示首页 | ✅ 通过 | `verified-new-home-final-3002.png` |
| 首页有进入 `/codesets` 的入口 | ✅ 通过 | 首页导航与 CTA |
| 登录页 Logo 不再黑底 | ✅ 通过 | `verified-new-login-3002.png` |
| 登录后工作区顶栏 Logo 更新 | ✅ 通过 | `verified-codesets-new-logo-3002.png` |
| 点击工作区 Logo 回首页 | ✅ 通过 | 浏览器返回 `afterLogoClickPath: "/"`，截图 `verified-after-logo-click-home-3002.png` |
| 前端生产构建 | ✅ 通过 | `npm run build` |

## 部署步骤记录

本次未重启 `192.168.67.3:3000` 上的既有服务，避免中断当前运行环境。要让 3000 展示新首页，需要在部署环境中重新构建并重启前端服务，例如 Docker Compose 前端服务或当前 Next.js 进程。

## 风险与替代验证

- 风险: 3000 仍是旧构建，用户直接访问 3000 暂时看不到新页面。
- 替代验证: 已在同一源码目录用 3002 启动预览服务，并通过 Chromium DevTools 协议完成截图和点击验证。
- 上线前建议: 重启 / 重新部署 3000 后，对 `http://192.168.67.3:3000/` 和登录后 `/codesets` 再截一次生产地址截图。
