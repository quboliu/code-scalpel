# 04 部署与验证

## 文档信息

- Task ID: 202606181552-ua-cards-onboarding-guide-export
- 需求标题: Cards 视图补齐 UA onboarding guide 导出
- 日期: 2026-06-18
- 执行人: Codex
- 部署环境: 本地 Docker 3000

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| TypeScript | `npx tsc --noEmit` | 通过 | `npm run typecheck` 不存在，改用直接 tsc |
| Lint | `npm run lint` | 通过 | 仅有既有 warning |
| 生产构建 | `npm run build` | 通过 | 仅有既有 warning |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Cards 导出 | `npm run test -- ua-cards-export-menu.test.ts` | 通过 | 1 个测试文件，7 个测试通过 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端部署 | `scripts/deploy-frontend-cached.sh` | 通过 | 复用 deps image，未执行 `npm ci` |
| HTTP 可达 | `curl -I .../graph?view=cards` | 通过 | HTTP 200 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 导出菜单显示 Markdown 项 | 关闭首次 onboarding overlay 后，点击导出按钮，菜单出现“导读 Markdown” | 真实 Chromium 验证通过，console error 0 | 是 |
| 菜单视觉 | 菜单不遮挡自身内容，新增项可读 | 截图 `/tmp/ua-cards-onboarding-export-menu.png` 正常 | 是 |

## 5. 部署步骤记录

1. 执行 `scripts/deploy-frontend-cached.sh`。
2. 脚本复用 `code-scalpel-deps:e4e0e23df019434a`。
3. 重新构建 `code-scalpel:latest` 并重建 `codescalpel-frontend`。
4. 通过 `curl` 和真实浏览器验证 3000。

## 6. 实际验证结果

### 6.1 成功项

- Markdown 生成纯函数单测通过。
- TypeScript 检查通过。
- Lint 和生产构建通过，仅有既有 warning。
- 3000 前端已部署。
- 真实浏览器验证导出菜单中可见“导读 Markdown”，console error 为 0。

### 6.2 失败项

- `npm run typecheck` 失败，原因是前端包没有该脚本；已改用 `npx tsc --noEmit`。
- 首次 frontend-verify 登录尝试失败，原因是从 compose 取到的默认密码不是当前后端有效凭证；改为在登录页使用真实预填账号按钮登录。
- 一次真实鼠标点击导出按钮未打开菜单，根因是首次 onboarding overlay 覆盖整页；关闭 overlay 后同一路径通过。

### 6.3 无法验证项

- 原因: 无。
- 风险: 无。
- 替代验证: 无。

## 7. 验证证据

- Vitest: `ua-cards-export-menu.test.ts` 7/7 通过。
- TypeScript: `npx tsc --noEmit` 通过。
- Build: `npm run build` 通过。
- 部署: `codescalpel-frontend` Up，端口 `0.0.0.0:3000->3000`。
- HTTP: `HTTP/1.1 200 OK`。
- 浏览器: `ONBOARDING_EXPORT` 输出包含 `title: "导读 Markdown"`，console error 0。
- 截图: `/tmp/ua-cards-onboarding-export-menu.png`。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 否。
