# 04 验证记录

## 静态验证

- `git diff --check`：通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。构建过程中出现仓库既有 React hook / img lint warning，本次 breadcrumb 改动无新增阻断错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml build frontend`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过。
- `curl .../graph?view=cards`：返回 `200`。
- Docker build 过程中出现一行 BuildKit 缓存相关 `WORKDIR /app not found`，但同一步随后重新执行成功，最终镜像导出、容器替换和 HTTP 验证均成功。

## 症状级浏览器验证

使用 `frontend-verify` 对真实部署的 `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` 做 Chromium 冒烟：

- overview breadcrumb：文本为 `项目概览`，不显示 `ua-cards-breadcrumb-esc-hint`。
- 点击 `layer:Shared Packages` 后：
  - breadcrumb 文本为 `项目概览›Shared Packages(按 Esc 返回)`。
  - `ua-cards-breadcrumb-esc-hint` 存在。
  - 可见节点数为 `22`。
- 按 `Escape` 后：
  - breadcrumb 回到 `项目概览`。
  - Esc hint 消失。
  - 可见节点数回到 `8`。
- Console errors：`0`。
- 截图：`/tmp/ua-cards-breadcrumb-esc-hint.png`。
