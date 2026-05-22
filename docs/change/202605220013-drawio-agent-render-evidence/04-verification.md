# 部署与验证

## 文档信息

- Task ID: 202605220013-drawio-agent-render-evidence
- 日期: 2026-05-22

## 构建检查

- 执行 `npm run build`。
- 结果：通过。`/draw` 路由完成生产构建。
- 注意：该构建命令会覆盖正在运行的 `next dev` 的 `.next` 缓存，后续已恢复 3005 dev 服务。

## 单元测试

- 执行 `npm run test`。
- 结果：部分通过，整体失败。
- 失败原因：3 个既有 graph 测试文件导入已不存在的路径：
  - `@/app/(dashboard)/codesets/[id]/graph/_lib/types`
  - `@/app/(dashboard)/codesets/[id]/graph/_lib/lodPolicy`
  - `@/app/(dashboard)/codesets/[id]/graph/_lib/worldLayout`
- 通过情况：其余 3 个测试文件、9 个测试用例通过。
- 判断：失败项与本次 drawio AI source 传参修复无关，但仍是仓库既有测试债务。

## 症状级复现证据

修复前证据文件：

- `docs/change/202605220013-drawio-agent-render-evidence/repro-shots/evidence-before.json`

关键事实：

- 浏览器 SSE 事件包含 `agent.thought`、`source.delta`、`source.final`、`done`。
- UI 显示 `+1253 字符`。
- Source Monaco model 长度为 1253，内容是默认“开始 / 处理 / 结束”流程图。
- drawio iframe `load` 消息也只包含默认流程图 XML。
- 截图显示画布仍是默认流程图，未出现 pg 结构图。

## 修复后验证证据

修复后证据文件：

- `docs/change/202605220013-drawio-agent-render-evidence/repro-shots/evidence-after.json`
- `docs/change/202605220013-drawio-agent-render-evidence/repro-shots/04-after-completed-expanded.png`

关键事实：

- 浏览器请求体：`{"engine":"drawio","message":"绘制pg结构图","source":""}`，默认占位 source 已不再提交。
- SSE 事件包含 `agent.thought`、`source.delta`、`source.final`、`done`。
- UI 显示 `+4452 字符`。
- Source Monaco model 长度为 4452，包含 `pg_class`、`pg_attribute`、`pg_index` 等 PostgreSQL 结构内容。
- drawio iframe 收到新的 `load` 消息，`modelBounds` 从默认图的约 `121x301` 变为约 `776x410.5`，XML 包含 pg 结构图。
- 截图显示画布已渲染 pg 结构图。

## 部署记录

- 未启动新端口。
- 复用 `http://127.0.0.1:3005/draw`。
- 构建验证期间 `.next` 被 production build 覆盖，导致 3005 dev chunk 404；已仅重启本任务的 3005 dev 进程并恢复 HTTP 200。
- 未触碰 3000、3002、后端、数据库等其它服务。

## 结论

核心症状已用浏览器自动化复现并验证修复。3005 当前可访问，审阅地址为 `http://192.168.67.3:3005/draw`。
