# 部署与验证

## 文档信息

- Task ID: `202604120448-graph-templates-scroll-fix`
- 日期: `2026-04-12`

## 构建/编译检查

### 前端生产构建

- 命令：`cd web/app && npm run build`
- 结果：`✅ 通过`
- 说明：Next.js 生产构建成功，`/graph-templates` 页面包含在构建产物中。

## 单元测试

### 本次修复相关目标测试

- 命令：`cd web/app && npx vitest run src/__tests__/components/graph-renderer.test.tsx`
- 结果：`✅ 通过`
- 覆盖点：验证 `GraphRenderer` 在 `interactionMode="static"` 时会切换为 `overflow-hidden`、`pointer-events-none`，且不再保留内部滚动能力。

### 现有前端全量测试

- 命令：`cd web/app && npm run test`
- 结果：`⚠️ 存在仓库既有失败`
- 失败项：`src/__tests__/lib/graph-types.test.ts > shortenLabel > truncates long plain name`
- 失败现象：断言期望长度 `20`，实际为 `25`
- 结论：该失败与本次模板列表滚动修复无直接关联，本次新增测试未失败。

## 集成/页面验证

### 线上页面现状确认

- 通过登录接口获取 token 后，调用模板接口：
  - `GET /api/v1/templates?kind=diagram&page=1&page_size=30`
  - 返回 `total = 137`
- 结论：模板数据确实超过第一页，用户“卡在第一页”的感知不是因为数据不足。

### 线上页面滚动逻辑确认

- 使用 Chromium CDP 注入登录态并访问 `http://192.168.67.3:3000/graph-templates`
- 初始卡片数：`30`
- 将 Dashboard 的 `<main>` 程序性滚动到底部并触发 `scroll` 后：
  - 卡片数从 `30` 增加到 `60`
  - `main.scrollTop` 从 `0` 变为 `2033`
- 结论：分页接口与 `fetchNextPage()` 本身可正常工作，问题集中在用户真实交互落点上。

### 本地修复后页面验证

- 本地以构建产物启动前端实例：`http://127.0.0.1:3300`
- 使用 Chromium CDP 注入登录态并访问 `/graph-templates`
- 验证结果：
  - 首个图模板预览容器 class 含 `overflow-hidden pointer-events-none select-none`
  - 不再保留原先的交互式内部滚动容器形态
  - 页面初始卡片数为 `30`
  - 将 `<main>` 程序性滚动到底部后，卡片数增加到 `60`
- 结论：修复后的模板卡片预览已切换为静态预览，不再参与内部滚动；列表继续可触发下一页加载。

## 部署步骤记录

本次执行了本地 Docker 前端重部署：

1. `docker compose -f deployments/docker-compose.yml build frontend`
2. `docker compose -f deployments/docker-compose.yml up -d frontend`
3. `docker compose -f deployments/docker-compose.yml ps frontend`
4. `curl -I -s http://127.0.0.1:3000/graph-templates | head`

结果：`codescalpel-frontend` 已基于新镜像重建并重新启动，`3000` 端口返回 `200 OK`。

## 实际验证结果记录

| 验证项 | 结果 | 说明 |
| --- | --- | --- |
| `/graph-templates` 页面构建成功 | ✅ | `npm run build` 通过 |
| 静态预览模式目标测试 | ✅ | 新增 `graph-renderer.test.tsx` 通过 |
| 线上模板总数大于 30 | ✅ | API 返回 `total = 137` |
| 线上滚动到底可拉取第二页 | ✅ | 程序性滚动后 `30 -> 60` |
| 本地修复后预览容器不再可交互 | ✅ | DOM class 已切换为 `overflow-hidden + pointer-events-none` |
| 本地修复后滚动仍可拉取第二页 | ✅ | 程序性滚动后 `30 -> 60` |
| 本地 Docker 前端已重部署 | ✅ | `codescalpel-frontend` 已重建并启动 |
| Docker 暴露页面可访问 | ✅ | `http://127.0.0.1:3000/graph-templates` 返回 `200 OK` |
| 前端全量测试 | ⚠️ | 存在既有失败，与本次改动无关 |
