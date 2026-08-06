# 04 验证记录

## 静态与单元验证

- `git diff --check`：通过。
- `npm run test -- ua-cards-navigation-history`：通过，`1` 个测试文件、`5` 个测试用例全部通过。
- `NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。构建过程中出现仓库既有 React hook / img lint warning，本次 Cards 历史导航改动无新增阻断错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml build frontend`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过，`codescalpel-frontend` 已重建并启动。
- `curl .../graph?view=cards`：
  - 容器刚启动时一次返回 `000`，原因是 frontend 尚未 ready。
  - 等待后重试返回 `200`。

## 症状级浏览器验证

使用 `frontend-verify` 对真实部署的 `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` 做 Chromium 冒烟：

- 初始进入 Cards 视图，`ua-cards-dashboard-shell` 存在，onboarding 已跳过。
- 点击 `layer:Shared Packages` 后：
  - 侧栏出现 `ua-cards-navigation-history`。
  - 历史条文本为 `上一步概览项目概览当前Shared Packages`。
  - 历史项数量为 `1`。
  - header 级 `ua-cards-history-back` 存在。
- 继续点击 `pkg:pkg/exporter` 后：
  - 历史条文本为 `上一步概览项目概览层Shared Packages当前pkg/exporter`。
  - 历史项数量为 `2`。
  - 当前上下文为 `当前pkg/exporter`。
- 点击第一条历史项后：
  - 回到项目概览层。
  - 历史条消失，header 上一步按钮消失。
  - 当前可见节点数回到 `8`。
- Console errors：`0`。
- 可见历史条截图：`/tmp/ua-cards-navigation-trail-visible.png`。
