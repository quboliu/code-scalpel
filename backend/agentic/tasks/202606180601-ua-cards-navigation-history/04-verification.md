# 04 验证记录

## 静态检查与单测

- `git diff --check`：通过。
- `cd web/app && npm run test -- ua-cards-navigation-history`：通过，1 个测试文件、3 个测试通过。
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过；输出中仅有既有 lint warning。

## 部署

- `docker compose -f deployments/docker-compose.yml build frontend`：通过；镜像内 Next build 通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过，`codescalpel-frontend` 已重启。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：HTTP 200。

## 真实浏览器验证

使用 `frontend-verify` 打真实 3000 endpoint：

- 初始 overview：没有 `ua-cards-history-back`。
- 点击 `Runtime api` layer：出现“返回概览”和 `ua-cards-history-back`。
- 点击 `pkg/api` package：出现“返回包”和 `ua-cards-history-back`。
- 点击 `router.go` file：右侧文件详情出现。
- 第一次点击“上一步”：恢复到 package 上下文，文件详情消失，仍在 package detail。
- 第二次点击“上一步”：恢复到 layer 上下文，出现“返回概览”和层内包。
- 第三次点击“上一步”：恢复到 overview，`ua-cards-history-back` 消失。
- Console errors 为 0。
- 截图：`/tmp/ua-cards-navigation-history.png`，已人工查看，UI 无明显错位。
