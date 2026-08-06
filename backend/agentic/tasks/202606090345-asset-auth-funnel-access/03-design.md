# 03 方案设计

## 总思路

把散落鉴权谓词 funnel 进 `pkg/api/access` 深模块，纯等价重构，按可独立验证的子切片推进，每片 build+test+真实 endpoint 验证后提交。

## 子切片划分

### Slice 1a — Project 单对象读守卫（7 处）
将 `project.OwnerID != userID && project.Visibility != models.VisibilityPublic`
替换为 `!access.CanRead(userID, &project.OwnerID, project.Visibility == models.VisibilityPublic)`。
- 站点：artifact:374、space:1184、job:189(job.Project)/208、graph:522、generation:393、files:333。
- 纯 Go 布尔，无 SQL 风险，等价性最清晰。**先做。**

### Slice 1b — Project 列表谓词
- 无限定列站点（直接套 `VisibleClause(userID, Public)`）：doccreation/project_discovery:73、doccreation/service:2525、observability:709。
- **表限定列站点**（`projects.owner_id = ? OR projects.visibility = ?`，observability ×10，JOIN 场景）：
  **坑**：`VisibleClause` 产出无限定列，JOIN 下列名歧义。
  **对策**：给 access 增 `VisibleClauseFor(column, ownerCol, actor, shared...)` 或让 `VisibleClause` 接受可选表别名前缀，产出 `projects.owner_id = ? OR projects.visibility IN ?`。保持原 API 简单版不变（加法演进）。

### Slice 1c — system 系范式/技能列表谓词
DocumentTemplate / DiagramTemplate / Skill 的 `visibility = ? OR owner_id = ?`（含表别名 `t.` 变体）
→ `VisibleClause(...)` / 限定变体，sharedValue 传各自 System 常量。
- 站点：diagramparadigm:53/88、doccollection:1397、doccreation:distill596/paradigm20+268/service1779+2573、composerctx/resolver:155/233/254/311/332、agent/session:239。
- 注意 `t.` 别名变体需限定列能力（依赖 1b 的 access 扩展）。

### 暂不动
- Space `project_id AND (visibility=project OR owner)`：项目内共享语义，非 owner/public，形状不匹配通用谓词，单独评估（slice 后续）。

## access 包变更（slice 1b 引入）

加列限定能力，建议签名（加法，不破坏现有）：
```go
// VisibleClauseCol 同 VisibleClause，但列名带表别名前缀（JOIN 场景）。
func VisibleClauseCol(prefix string, actor uuid.UUID, sharedValues ...any) (string, []any)
// prefix="projects." → "projects.owner_id = ? OR projects.visibility IN ?"
```

## 等价性论证

- 单对象：`!(A==actor) && !(vis==pub)` ≡ `!(A==actor || vis==pub)` = `!CanRead`。✓
- 列表：`owner_id = ? OR visibility = ?` ≡ `owner_id = ? OR visibility IN (?)`（单元素 IN）。需验证 GORM 渲染 `IN ?` 对单值/`[]any{single}` 正确。

## 兼容性 / 回滚

- 纯等价重构，无 schema 变更，无数据迁移。
- 回滚：git revert 对应 commit 即可，无残留状态。

## 验证方案

每子切片：`go build ./...` + 相关包 go test + 真实 deployed endpoint 三态（owner 读自有 / 非 owner 读他人私有被拒 403 / 任意人读公开 200）。详见 04。
