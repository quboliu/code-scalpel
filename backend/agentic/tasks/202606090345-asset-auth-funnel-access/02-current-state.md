# 02 现状分析（一手复核）

## access 包现状（pkg/api/access/policy.go）

- `CanRead(actor uuid.UUID, owner *uuid.UUID, shared bool) bool`：owner==actor 或 shared 为真则可读。
- `CanMutate(actor uuid.UUID, owner *uuid.UUID) bool`：仅 owner（nil owner = 平台资产不可改）。
- `VisibleClause(actor uuid.UUID, sharedValues ...any) (string, []any)`：
  - 无 sharedValues → `"owner_id = ?", [actor]`
  - 有 → `"owner_id = ? OR visibility IN ?", [actor, sharedValues]`
- 已有 table-test（policy_test.go 三变体）。

## 各 asset model 可见性形态（已读 model 源码复核）

| asset | 属主字段 | 可见性 | 备注 |
| --- | --- | --- | --- |
| Project | OwnerID uuid（非指针）| Visibility ∈ {public,private} 二元 | 有 `IsPublic()` 方法 |
| DiagramSet | OwnerID *uuid | source_kind + published_version_no 指针混合 | 无 visibility 列 |
| DocumentCollection | OwnerID uuid | Visibility string default private | Document 的属主容器 |
| Document | CreatedBy + CollectionID→Collection.OwnerID | 继承 collection（两级）| publish 指针 published_revision_id |
| DocumentTemplate | OwnerID *uuid | Visibility ∈ {system,private,**project**} | **project 档疑似定义即死** |
| DiagramTemplate | OwnerID *uuid | Visibility ∈ {system,private,public} | 三档 |
| Skill | OwnerID *uuid | Visibility ∈ {system,public,private} | 三档 |

## 散落谓词站点（grep 实证）

### 单对象读守卫（Project，二元 public）——7 处
`project.OwnerID != userID && project.Visibility != models.VisibilityPublic`
- artifact/service.go:374, space/service.go:1184, job/service.go:189(job.Project) & 208, graph/service.go:522, generation/service.go:393, files/service.go:333

### 列表谓词 `owner_id = ? OR visibility = ?`——按词表分组
- **Project(public)**：observability(297/310/318/325/347/431/470/645/709/722/946 共 11)、doccreation/project_discovery.go:73、doccreation/service.go:2525
- **DocumentTemplate(system)**：doccollection:1397、doccreation/distill:596、paradigm:20/268、service:1779/2573、composerctx/resolver:233/254
- **DiagramTemplate(system)**：diagramparadigm:53/88、composerctx/resolver:311/332
- **Skill(system)**：composerctx/resolver:155、agent/session:239

### 形状不同（本切片不动）
- Space：`project_id = ? AND (visibility = ? OR owner_id = ?)`（SpaceVisibilityProject = 项目内共享，非 owner/public）— space:288/1046/1316。

## 复核要点结论

- Project.OwnerID 是值类型 uuid.UUID，调 `CanRead` 需取地址 `&project.OwnerID`。
- 列表谓词全是 `OR` 二元，与 `VisibleClause(actor, sharedVal)` 产出 `owner_id = ? OR visibility IN ?` **逻辑等价**（`IN (x)` 等价 `= x`），SQL 文本不同但结果集相同——需在验证阶段确认 GORM 对单元素 `IN ?` 的渲染正确。
- DocumentTemplate 的 `project` 档无消费 → slice 2 收敛时可安全废弃（本切片不处理）。
