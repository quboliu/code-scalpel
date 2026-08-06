# 验证记录

## 文档信息

- Task ID: 202605220558-space-launch-hardening
- 日期: 2026-05-22

## 验证项

| 验证项 | 结果 | 说明 |
| --- | --- | --- |
| `/usr/local/go/bin/go test ./pkg/agent` | 先失败后通过 | 初始失败为 `skills.project_id` 缺列；修复测试 schema 后通过 |
| `/usr/local/go/bin/go test ./pkg/agent ./pkg/api/space ./pkg/api ./internal/models` | 先失败后通过 | 发现 SQLite `:memory:` 多连接导致异步测试 `no such table`，限制测试库连接数为 1 后通过 |
| `/usr/local/go/bin/go test ./...` | 通过 | 全仓库 Go 测试通过 |
| `npm run build` | 通过 | Next.js 生产构建通过，`/codesets/[id]/space` 正常进入构建产物 |
| `git diff --check` | 通过 | 未发现空白错误 |

## 关键修复验证

### Agent 测试 schema

修复前错误：

```text
SQL logic error: table skills has no column named project_id
```

修复后 `go test ./pkg/agent` 通过。

### SQLite 内存库异步测试

修复前错误：

```text
SQL logic error: no such table: agent_sessions
```

原因是 SQLite `:memory:` 每个连接独立，Agent goroutine 可能从连接池拿到另一个空内存库。修复仅限测试 helper：`sqlDB.SetMaxOpenConns(1)`，不影响生产 PostgreSQL。

### Space 上传与预览

后端编译和前端构建均通过。当前支持：

- Markdown/CSV/Graphviz/SVG：UTF-8 inline 存储与预览。
- PNG/JPEG：base64 inline 存储与 `<img>` 预览。
- 上传大小限制：5MB。

## 未执行项

- 未启动完整后端 + PostgreSQL + Neo4j + LLM 的集成环境进行真实浏览器点击验证。
- 未调用真实 LLM 生成 profile-card 内容。

## 验证结论

本轮修复已消除已知测试失败，补齐 Space 图片上传预览与 profile-card 失败状态闭环。代码层和构建层已达到上线前可验证状态；开发环境可直接重新分析内置项目进行症状级验收。
