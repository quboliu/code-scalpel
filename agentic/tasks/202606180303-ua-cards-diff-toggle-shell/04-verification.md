# 04 验证记录

## 静态检查

- `git diff --check`：通过。

## 前端测试

- `cd web/app && npm run test -- ua-cards-model geojson-api`：通过。
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。构建中存在仓库既有 lint warning，本次改动未新增阻断错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml build frontend`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过，`codescalpel-frontend` 已重新创建并启动。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `HTTP/1.1 200 OK`。

## 症状级验证

使用 `frontend-verify` 对真实部署地址 `http://192.168.67.3:3000` 做浏览器验证。

验证路径：

1. 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
2. 固定中文、暗色主题，并关闭 onboarding 遮罩。
3. 等待 Cards ReactFlow 节点和 `ua-cards-diff-toggle` 渲染。
4. 断言无 diff 数据时按钮禁用，title 为“当前分析没有可展示的差异数据”。
5. 按真实交互进入 layer → package → file 选中态。
6. 点击禁用态 diff 按钮，断言选中态没有被清空。
7. 切换回 `?view=map` 做冒烟，确认原地图入口仍能加载。

结果：

- Cards 页面没有出现 `Cards Graph is not ready`。
- DiffToggle 文案为 `差异OFF`，按钮处于禁用态。
- 选中态点击前后均为 `1`，禁用态 diff 入口不会误清选择。
- Map 视图冒烟通过。
- Console error 数量：`0`。
- 截图：`/tmp/ua-cards-diff-toggle-shell.png`。

备注：第一次验证脚本直接点击总览第一节点，未出现选中态。根因是 Cards 当前交互为分层 drill-down：总览点 layer 进入 layer，点 package 进入包详情，进入包详情后点 file/symbol 才产生选中态。验证脚本已按真实交互链路修正。
