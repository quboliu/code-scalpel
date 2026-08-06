# 04 验证记录

## 静态检查与单测

- `git diff --check`：通过。
- `cd web/app && npm run test -- ua-cards-code-viewer`：通过，1 个测试文件、3 个测试通过。
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过；输出中仅有既有 lint warning。

## 部署

- `docker compose -f deployments/docker-compose.yml build frontend`：通过；镜像内 Next build 通过，输出中仅有既有 Node engine / npm audit / lint warning。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过，`codescalpel-frontend` 已重启。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：HTTP 200。

## 真实浏览器验证

使用 `frontend-verify` 打真实 3000 endpoint：

- 打开 Cards 视图，设置中文和 dark theme，跳过 onboarding。
- 点击 `Runtime api` layer 后，页面出现“返回概览”。
- 点击 `pkg/api` package 后，页面出现“返回包”。
- 点击 `router.go` 文件节点后，右侧详情出现“打开代码”。
- 点击“打开代码”后，`ua-cards-code-viewer` 和 `ua-cards-code-copy` 出现。
- 文件模式下复制按钮存在，点击后 title 变为“已复制”。
- 符号模式下 `ua-cards-code-focus-toggle` 出现，切换前 `aria-pressed=false`、无折叠段、3 行高亮；切换后 `aria-pressed=true`、2 个折叠段、3 行高亮保持。
- Console errors 为 0。
- 截图：`/tmp/ua-cards-code-viewer-tools.png`，已人工查看，无明显布局错位。

## 已知验证噪声

- 一次 Puppeteer 探针脚本把 Node 变量直接写进 `page.evaluate` 内部，导致脚本自身 `ReferenceError: fileId is not defined`，已修正后重跑通过。
- 一次尝试 `overridePermissions('clipboard-read', 'clipboard-write')` 被当前 Chromium context 拒绝，移除权限授予后使用真实点击验证，复制按钮仍成功变为“已复制”。
