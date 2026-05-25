# 部署与验证

## 文档信息

- Task ID: 202605240416-task-services-i18n-completion
- 日期: 2026-05-24

## 验证环境

- 工作目录: `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/feat-task-services-en`
- 前端目录: `web/app`
- 本地验证服务: `http://127.0.0.1:3001`
- 远端用户页面: `http://192.168.67.3:3000/tasks/services`

## 构建与编译检查

- `npm run build` 第一次失败，原因是 Next App Router 的 `page.tsx` 不允许导出 `serviceName` 等非页面字段。
- 修复方式: 将这些 helper 改为文件内私有函数。
- `npm run build` 第二次通过，`/tasks/services` 出现在构建 route 列表中。

## 单元与回归测试

- 新增 `web/app/src/__tests__/tasks/services-i18n.test.tsx`。
- 第一次运行失败，原因是本地 `node_modules` 未安装，`vitest` 不存在。
- 执行 `npm ci` 后重新运行:

```text
Test Files  1 passed (1)
Tests       2 passed (2)
```

## 症状级验证

回归测试直接渲染 `/tasks/services` 页面，并模拟 `/observability/overview` 返回用户指出的英文字段。

中文 locale 断言:

- 页面出现 `当前请求由 API 服务处理`。
- 页面出现 `API 服务`、`正常`、`Bucket 缺失`、`降级`。
- 页面出现 `Neo4j 浏览器`、`检查图数据并执行 Cypher 查询`。
- 页面出现 `API 请求速率`、`请求/秒`。
- 页面 DOM 不再包含 `Current request served by API server`。
- 页面 DOM 不再包含同页已知的英文链接说明、指标名称和 `req/s` 单位。

英文 locale 断言:

- 页面仍显示 `Current request served by API server`、`API Server`、`up`、`Neo4j Browser`、`Inspect graph data and run Cypher queries`、`API request rate`、`req/s`。

## 集成与冒烟验证

- `curl -I http://192.168.67.3:3000/tasks/services` 返回 200，用户页面可访问。
- 直接访问 `http://192.168.67.3:8080/api/v1/observability/overview` 返回 `Authorization header is required`，确认 API 需要登录态。
- 本分支开发服务已启动到 `http://127.0.0.1:3001`，未登录访问 `/tasks/services` 返回 302 到 `/login`，符合当前认证保护。

## 部署步骤记录

本任务未执行生产部署。已在本地启动开发服务供人工登录验证:

```text
http://127.0.0.1:3001
```

如果需要让局域网其他机器访问，可使用:

```text
http://192.168.67.3:3001
```

## 风险与替代验证

- 因未持有登录态，未直接在真实 API 数据的已登录浏览器中截图验证。
- 已用页面级 DOM 测试模拟真实 API 响应字段，覆盖用户报告的具体症状和同页同类字段。
- 动态错误详情保留后端原文，不强行翻译，避免影响故障排查。
