# 04 部署与验证

## 文档信息

- Task ID: 202606010306-document-publish-closure
- 需求标题: Document 发布闭环：published 指针、公共读快照、publish/unpublish 与公共列表
- 日期: 2026-06-01
- 执行人: Codex
- 部署环境: 本地 worktree，不部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 构建 | `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go build ./...` | 通过 | 默认 Go cache 在只读目录，已改用 `/tmp/codex-go-cache` |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| doccollection | `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go test ./pkg/api/doccollection` | 通过 | 新增 Document 发布闭环测试 |
| doccreation | `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go test ./pkg/api/doccreation` | 通过 | 补测试 schema，适配新增 `documents.published_revision_id` 与既有 `diagram_sets.published_version_no` |
| API 包集合 | `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go test ./pkg/api/...` | 通过 | 覆盖相关 API 包回归 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 公共读快照 | service 单测：publish -> 非 owner get -> owner edit -> 非 owner get | 通过 | 非 owner 始终读 published revision snapshot |
| 公共列表 | service 单测：publish -> list -> unpublish -> list | 通过 | 列表只含 `published_revision_id IS NOT NULL` 文档 |
| 并发冲突 | service 单测：expected revision 过期后 publish | 通过 | 返回 `ErrVersionConflict`；handler 映射 409 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 发布后非 owner 读 | 返回 published markdown | 单测断言返回发布时 markdown | 通过 |
| owner 编辑后非 owner 读 | 仍返回旧 published markdown | 单测断言 owner 读 live、非 owner 读旧快照 | 通过 |
| 下架后公共读 | 404 / 公共列表消失 | 单测断言 `ErrDocumentNotFound` 且 public list total=0 | 通过 |
| 过期 expected revision | 冲突错误 | 单测断言 `ErrVersionConflict` | 通过 |
| collaborator 权限 | 可读 live，不可 publish/unpublish | 单测断言 collaborator get 成功，publish/unpublish 返回 not found | 通过 |

## 5. 部署步骤记录

1. 本片不部署。
2. 启动期迁移已挂在 AutoMigrate 后：`MigrateDocumentPublishedRevision`。

## 6. 实际验证结果

### 6.1 成功项

- `go test ./pkg/api/doccollection` 通过。
- `go test ./pkg/api/doccreation` 通过。
- `go test ./pkg/api/...` 通过。
- `go build ./...` 通过。
- `git diff --check` 通过。

### 6.2 失败项

- 首次 `go test ./pkg/api/doccollection` 因默认 Go build cache 位于 `/home/quboliu/.cache/go-build` 且只读失败；改用 `GOCACHE=/tmp/codex-go-cache` 后解决。
- 一次 doccollection 测试失败是测试把正文关键字当 title 搜索；公共列表需求是按 title 搜索，已修正测试输入。
- 一次 `go test ./pkg/api/...` 失败是 doccreation 测试 sqlite schema 缺新增 `documents.published_revision_id`，同时缺当前分支 Diagram 模型已有的 `diagram_sets.published_version_no`；已补测试 schema。

### 6.3 无法验证项

- 原因: 按任务约束不启动 Docker/compose，不做真实 HTTP 冒烟。
- 风险: handler 层没有新增独立 HTTP 单测。
- 替代验证: handler 按现有错误映射模式实现并通过全仓 build；service 层症状级单测覆盖核心行为。

## 7. 验证证据

- `ok github.com/quboliu/code-scalpel/backend/pkg/api/doccollection`
- `ok github.com/quboliu/code-scalpel/backend/pkg/api/doccreation`
- `ok github.com/quboliu/code-scalpel/backend/pkg/api/diagramset`
- `GOCACHE=/tmp/codex-go-cache /usr/local/go/bin/go build ./...` 无错误输出。
- `git diff --check` 无错误输出。

## 8. 验证结论

- 是否满足上线前最小验证要求: 满足本片后端最小验证要求。
- 是否存在阻塞: 无。
