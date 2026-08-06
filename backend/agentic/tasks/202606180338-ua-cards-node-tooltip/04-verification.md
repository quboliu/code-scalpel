# 04 验证记录

## 静态检查

- `git diff --check`：通过。

## 单元测试

- `cd web/app && npm run test -- ua-cards-node-tooltip ua-cards-model geojson-api`：通过。
- 结果：3 个测试文件、5 个用例通过。

覆盖内容：

- `CardsNodeTooltip` 无 hover 数据时不渲染。
- 有 hover 数据时展示节点标题、路径/详情、入边数、出边数、总连接数和关系类型标签。
- Cards model 与 geojson API 相关测试保持通过。

## 构建

- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`：通过。
- 构建中仍有仓库既有 lint warning，本任务没有新增阻断错误。

## 部署

- `docker compose -f deployments/docker-compose.yml build frontend`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`：通过，`codescalpel-frontend` 已重新创建并启动。
- `curl -I http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`：返回 `HTTP/1.1 200 OK`。

## 症状级验证

使用 `frontend-verify` 对真实部署地址 `http://192.168.67.3:3000` 验证：

1. 打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
2. 等待 React Flow 节点出现。
3. 鼠标移动到第一个可见节点中心。
4. 断言 `ua-cards-node-tooltip` 出现，并包含“总计”连接数文案。
5. 断言 tooltip 几何尺寸正常且不超出视口右侧/底部。
6. 鼠标移出节点，断言 tooltip 消失。
7. 切回 `?view=map` 做冒烟。

验证结果：

- Tooltip 出现：通过。
- Tooltip 文案包含节点标题、详情、入/出/总计连接数和关系类型标签：通过。
- Tooltip bottom `863`，视口高度 `920`，没有底部截断：通过。
- 鼠标移出后 tooltip 消失：通过。
- Map 视图冒烟：通过。
- Console error 数量：`0`。
- 截图：`/tmp/ua-cards-node-tooltip-fixed.png`。

备注：第一次真实截图发现底部节点 tooltip 的高度预估偏小，存在被视口底部截断风险；已把定位高度预估从 `190` 调整到 `270` 并复验通过。
