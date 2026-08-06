# 04 验证记录

## 静态检查

- `git diff --check`：通过。

## 单元测试

- `cd web/app && npm run test -- ua-cards-model geojson-api`：通过，2 个测试文件、3 个用例。
- 新增组件测试后，`cd web/app && npm run test -- ua-cards-model ua-cards-warning-banner geojson-api`：通过，3 个测试文件、5 个用例。

覆盖内容：

- 正常 Cards model 不产生 issue。
- `relEdge` 引用缺失 symbol 时产生 `dropped / invalid-reference` 诊断。
- `CardsWarningBanner` 无 issue 时不渲染。
- `CardsWarningBanner` 有 issue 时展示摘要，并可展开查看详情和复制入口。

## 构建

- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- 构建中仍有仓库既有 lint warning，本任务没有新增阻断错误。

## 部署

- `docker compose -f deployments/docker-compose.yml build frontend`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过，`codescalpel-frontend` 已重新创建并启动。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `HTTP/1.1 200 OK`。

备注：组件测试文件是在部署后补充，不影响运行时代码；部署镜像已包含本任务功能代码。

## 症状级验证

使用 `frontend-verify` 对真实部署地址 `http://192.168.67.3:3000` 验证：

- Cards 页面加载成功，React Flow 节点数为 `8`。
- 页面没有出现 `Cards Graph is not ready`。
- 当前真实数据没有诊断 issue，因此 `WarningBanner` 不显示，符合“不造假”的设计。
- Map 视图切换冒烟通过。
- Console error 数量：`0`。
- 截图：`/tmp/ua-cards-warning-banner.png`。
