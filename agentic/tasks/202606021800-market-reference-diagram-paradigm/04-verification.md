# 04 部署与验证

task: 202606021800-market-reference-diagram-paradigm

## 构建

- 后端 `go build ./...` → OK；`go test ./pkg/api/diagramparadigm/ ./pkg/api/drawchat/ ./internal/bootstrap/` → ok（含 3 个新 Reference 单测）。
- 前端 `tsc --noEmit` → 0 error。
- `docker compose -p deployments build server frontend` → 两镜像 Built（exit 0）。

## 部署（live 栈 project=deployments）

- `up -d --no-deps server frontend` → 仅 recreate，未碰 DB。
- server 启动日志确认 `MigrateDiagramParadigmReference: bound paradigm snapshot columns ready`。

## 单测（服务层症状级）

- `TestSetBinding_BorrowOtherUserPublic_Success`：借用他人 public 范式成功 + body 快照写入。
- `TestSetBinding_BorrowOtherUserPrivate_NotFound`：借用他人私有范式 → ErrDiagramTemplateNotFound（404，不泄漏）。
- `TestBinding_UpstreamWithdrawn_SnapshotFallback`：撤回后 GetBinding=upstream_withdrawn、LoadBoundParadigmBody 回落快照、跨引擎请求不注入。
- 顺手修复既有 drawchat 测试 schema 漂移（缺 forked_from_template_id）。

## live 真实端点 e2e（造测试数据 → 验证 → 清理）

| 步骤 | 期望 | 实测 |
| --- | --- | --- |
| 迁移列存在 | 3 列 | bound_paradigm_body_snapshot/snapshot_engine/snapshot_version_no ✓ |
| 建 public 图范式 + 建 user 图 | 成功 | paradigm/diagram 创建 ✓ |
| 借用 PUT binding | bound=true | bound=true, version_no=1, can_upgrade=false ✓ |
| 快照写入 DB | body+engine+version | body 非空 / mermaid / 1 ✓ |
| 上游撤回（archive）后 GET binding | upstream_withdrawn=true | bound=true, upstream_withdrawn=true, snapshot_version_no=1, can_upgrade=false ✓ |

注：单账户 e2e 用 archive 模拟「上游不可见」（unpublish→private 对 owner 自己仍可见，故 withdrawn 跨用户场景由单测覆盖）。

## puppeteer UI（注入 token，0 console error）

- `/market?type=diagram_paradigm`：范式卡渲染 + 「借用」按钮存在，0 error。
- `/diagram-sets/{id}`（借用者的图）：「图范式绑定」面板 + 「正在跟随」+ 范式名渲染，无 raw i18n key，0 error。

## 数据完整性 + 清理

- 验证测试数据（1 范式 + 1 图）已 SQL 清理。
- 基线恢复：**141 builtin / 0 user / 0 图范式 / 45 文档**。

## 状态

**已闭环上线**（S1 后端 + S2 借用入口 + S3 绑定面板，全部部署 + e2e 验证）。
