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

---

## 症状级验证（真实端点 + 两真实用户，primary agent 执行）

隔离栈（同 S1a，server :8580，`studio-*`/独立卷/独立 project，验完即拆）从 S1b worktree 构建镜像。迁移 `MigrateDiagramSetPublishedVersion: published version FK ready` 已确认执行。

发布闭环（A=admin owner，B=注册用户；**注意 update 是 PATCH，unpublish 是 POST**）：

| 断言 | 期望 | 实测 |
| --- | --- | --- |
| 发布前 B GET / 列表 | 404 / 不含 | 404 / False ✓ |
| A 发布(expected=latest) | 200 | 200 ✓ |
| 发布后 B 读 source | 已发布版 `A-->B` | `A-->B` ✓ |
| A PATCH 改为 `X-->Y` 后 A 读 | 最新草稿 `X-->Y` | `X-->Y` ✓ |
| **同上 B 读** | **仍旧发布版 `A-->B`** | **`A-->B` ✓（半成品不外泄）** |
| A republish 后 B 读 | `X-->Y` | `X-->Y` ✓ |
| 并发 expected 过期 | 409 | 409 ✓ |
| A unpublish 后 B GET | 404 | 404 ✓ |
| 跨用户 B PATCH / publish | 404 | 404 ✓（S1a 回归未破） |

核心可见性/快照隔离/并发/访问控制 **全部端到端通过**。

### ⚠️ 确认缺陷（S2 待修，非可见性问题）

`has_unpublished_changes` 在 owner PATCH 编辑后仍为 **False（应 True）**。
- 根因：`Update`（PATCH，编辑器自动存路径）改主表 `source` 但不 bump `latest_version_no`；而该 flag = `published_version_no IS NULL OR latest_version_no != published_version_no`，编辑后两者仍相等。
- 影响：仅「有未发布改动」UI 信号失灵；**不影响可见性/快照隔离正确性**（实测 B 编辑后仍读旧发布版）。消费该 flag 的编辑器 UI 属 S5，当前无 live 危害。
- 修法（留 S2 编辑器脏标记设计一并定）：按 published 版本 `TemplateBody` 比对 current `source` 计算该 flag，或 Update 时记 dirty 标记 / `source_updated_at` vs `published_at`。

### 测试脚本教训
首轮误用 PUT（实际 PATCH）+ unpublish 漏 `-X POST`（默认 GET），得到 gin `404 page not found`，一度疑似代码 bug；按调试纪律取一手证据（curl 返回体 = gin no-route 而非 service JSON）后定位为测试方法错误，非代码缺陷。

---

## 缺陷修复（has_unpublished_changes 内容比对，retrofit）

前述 `has_unpublished_changes` 编辑后失灵缺陷**已修复**（与文档侧同款内容比对范式）：
- `DiagramSet` 加非持久化 `HasUnpublishedChanges`（`gorm:"-"`）。
- `applyPublishedSnapshotsForViewer` 扩为对 owner 也加载 published 版本，按 `version.TemplateBody != row.Source` 内容比对算 flag（不依赖 latest_version_no）；builtin/非 owner 恒 false（owner-only 不泄漏）。
- DTO 改读该字段，不再用 `latest != published` 判定。
- 新增 `TestDiagramHasUnpublishedChangesContentBased`：走 `Update`（PATCH 改 source 不 bump 版本，即端点暴露 bug 的场景）→ owner flag=true、非 owner flag=false。旧逻辑此场景错误返 false。
- 端点复验留待下次起栈（Studio 前端验证）顺验。
