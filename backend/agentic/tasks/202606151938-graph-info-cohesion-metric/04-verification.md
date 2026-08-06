# 验证记录

## 静态检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript | `cd web/app && npx tsc --noEmit` | 通过 |
| 前端测试 | `make test-frontend` | 通过，26 个测试文件、154 个用例 |

## 部署验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 前端部署 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 成功，frontend / server / decompiler 镜像重建并启动 |
| 后端健康检查 | `curl -fsS http://192.168.67.3:8080/health` | 返回 healthy |
| 图谱页面访问 | `curl -fsSI http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` | HTTP 200 |

## 症状级验证

使用 `frontend-verify` skill 的 Puppeteer harness 访问真实 live 页面：

- 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`
- 操作：在 MapLibre canvas 上点击实际渲染的 package 色块。
- 断言：左侧 `graph-info-panel` 出现，且文本包含“内聚性”和内聚判定。
- 结果：通过，panel 文本包含“内聚性22%”与“功能分散 · 内聚低”。
- Console：`CONSOLE_ERRORS: 0`。
- 截图：`/tmp/graph-info-cohesion-canvas-click.png`。

## 已知验证细节

第一次 Puppeteer 验证未注入登录凭证，脚本在认证阶段失败；修正为从 compose 配置读取 demo 密码并通过环境变量传入后继续验证。

一次真实 `page.mouse.click` 选择了命中点但没有触发 MapLibre click；后续改用 Puppeteer 的 `page.click('canvas.maplibregl-canvas', { offset })`，成功走通真实 canvas 点击路径。
