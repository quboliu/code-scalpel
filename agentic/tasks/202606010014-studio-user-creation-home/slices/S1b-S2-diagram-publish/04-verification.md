# 04 验证说明

## 文档信息

- Task ID: 202606010235-diagram-publish-closure
- 需求标题: Diagram 发布闭环：published 指针、公共读快照、publish/unpublish 与并发保护
- 日期: 2026-06-01
- 负责人: Codex

## 1. 验证范围

- DiagramSet schema/model 新增 `published_version_no`。
- public scope 扩展为 builtin 或 published。
- owner 与非 owner 的 Diagram DTO 内容分流。
- publish/unpublish service 与 handler。
- 非 owner 版本接口只读 published version。
- 目标包单测与全仓编译。

## 2. 构建验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `GOCACHE=/tmp/codex-go-build /usr/local/go/bin/go build ./...` | 通过 | 默认 Go cache 在沙箱中只读，改用 `/tmp` cache |

## 3. 测试验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `GOCACHE=/tmp/codex-go-build /usr/local/go/bin/go test ./pkg/api/diagramset/...` | 通过 | 覆盖 Diagram 发布快照、下架、并发冲突、owner-only、builtin 只读 |

## 4. 实际单测覆盖

- 发布后非 owner `Get` 用户 Diagram，返回 published version 的 `TemplateBody`。
- owner 创建新版本后，owner `Get` 返回最新草稿；非 owner `Get` 仍返回旧发布版本。
- 非 owner `ListVersions` 只返回 published version；`GetVersion` 未发布版本返回 `ErrNotFound`。
- unpublish 后，非 owner `Get` 返回 `ErrNotFound`，`List` 不再包含该图。
- publish 使用过期 `expected_version_no` 返回 `ErrVersionConflict`。
- publish/unpublish 跨用户返回 `ErrNotFound`。
- builtin publish/unpublish 返回 `ErrBuiltinReadOnly`。

## 5. 失败与处理记录

- `gofmt` 初次执行失败：当前 shell PATH 找不到 Go 工具链。
  - 处理：确认 `/usr/local/go/bin/go` 与 `/usr/local/go/bin/gofmt` 存在，改用绝对路径。
- `go test ./pkg/api/diagramset/...` 初次执行失败：默认 build cache 位于只读的 `/home/quboliu/.cache/go-build`。
  - 处理：设置 `GOCACHE=/tmp/codex-go-build` 后重跑通过。

## 6. 未执行项

- 未启动服务做真实 HTTP 冒烟：用户明确禁止 docker/compose，本片也不要求前端或部署验证。
- 未提交 commit：用户明确要求不要 commit，等待 primary agent review。

## 7. 验证结论

本片必要构建与目标包测试已通过。Diagram 后端发布闭环在 service 层形成最小闭环；HTTP handler 已接好错误映射，但未做真实运行环境冒烟。
