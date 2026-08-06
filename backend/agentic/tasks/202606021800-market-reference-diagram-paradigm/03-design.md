# 03 方案设计

task: 202606021800-market-reference-diagram-paradigm

## 候选方案对比

### 可见性放开方式
- **A（选定）**：新增 binding 专用谓词 `bindVisibleTemplate`，放开到 `visibility IN ('system','public') OR owner_id=?`；保留 `findVisibleTemplate`（用于其它读路径）与 `findMutableTemplate`（owner-only，借用不可编辑）不变。
- B（否决）：直接改 `findVisibleTemplate` 含 public。否决——该函数被多处读路径复用，扩大可见性会波及非 binding 语义，风险外溢。

### 快照存储位置（Q3 兜底）
- **A（选定）**：DiagramSet 加 `bound_paradigm_body_snapshot`(text) + `bound_paradigm_snapshot_engine`(varchar) + `bound_paradigm_snapshot_version_no`(int, null)。借用/升级时写入。
- B（否决）：新建 snapshot 表。否决——1:1 关系，列内联更简单，无需 join。
- C（否决）：依赖「version 行不随 unpublish 删除」自然兜底。否决——无法覆盖「硬删除范式」场景（Q3 明确含删除），且语义不显式。

## 最终方案

复用绑定 plumbing，三层最小改动 + 前端入口。**借用 = 绑定别人的 public 图范式 + 同步写 body 快照**；fork 与 reference 共用 `bound_diagram_template_version_id` 但语义不同（fork 产新副本归属自己；reference 指针指向他人版本、跟随上游）。

### 变更点

#### 后端
1. **DiagramSet 快照列**（`internal/models/diagram_set.go` + `internal/bootstrap` 迁移）：
   - `BoundParadigmBodySnapshot string`（text）
   - `BoundParadigmSnapshotEngine string`（varchar）
   - `BoundParadigmSnapshotVersionNo *int`
   - 迁移参照既有 `migrate_diagram_fork.go` 风格（AutoMigrate 加列，幂等）。

2. **binding 可见性放开**（`pkg/api/diagramparadigm/service.go` 或 binding_service.go）：
   - 新增 `bindVisibleTemplate(userID, templateID)`：`status<>archived AND (visibility IN ('system','public') OR owner_id=?)`。
   - 新增 `bindVisibleTemplateVersionByID` 走 bindVisibleTemplate（替代 binding 路径里的 findVisibleTemplateVersionByID）。
   - `SetDiagramParadigmBinding`、`UpgradeDiagramParadigmBinding`、`GetDiagramParadigmBinding` 改用 bind* 变体。其它读路径不动。

3. **快照写入**：`SetDiagramParadigmBinding` 绑定成功后、`UpgradeDiagramParadigmBinding` 升级后，把命中版本的 `BodyMarkdown` / template.Engine / version.VersionNo 写进 DiagramSet 三个快照列（与 bound_version_id 同一次 Update，事务内）。

4. **Load 兜底**（`LoadBoundParadigmBody`）：
   - live 路径（现状）命中 → 返回 live body（同时机会性刷新快照可选，v1 不刷以免写放大）。
   - live 版本/模板失效（已撤回 visibility→private 不可见 / 已删除）→ 若快照非空且 `snapshot_engine == 请求 engine == d.Engine` → 返回快照 body（engineOK=true）；否则安静忽略。
   - **注意**：因 binding 现在可指向他人 public 范式，撤回后 live 查不到属正常路径，不是错误。

5. **GetBinding 撤回状态**（`DiagramParadigmBindingResponse` + `buildBindingResponse`）：
   - 新增字段 `UpstreamWithdrawn bool`、`SnapshotVersionNo *int`。
   - GetBinding：live 可见 → 正常（含 CanUpgrade）；live 不可见但快照非空 → `Bound=true, UpstreamWithdrawn=true, CanUpgrade=false`，带快照版本号；live 不可见且无快照 → 未绑（现状）。

#### 前端
6. **Market 借用入口**（`market/page.tsx`）：diagram_paradigm 卡片加「借用 / Use」按钮（与 Fork 并列，tooltip 区分「借用=跟随上游」vs「Fork=拷贝改造」）。点击打开选图 Dialog：列出我的、与范式同引擎的图（复用 `/diagrams?scope=mine` + engine 过滤），选中后 PUT `/diagrams/:id/paradigm`，body = 范式 default_version_id。
   - 拿 default_version_id：借用前 fetch 范式详情（`GET /diagram-paradigms/:id`）取 default_version_id。

7. **撤回/可升级提示**（图详情绑定区）：
   - CanUpgrade → 「可升级到新版」按钮（已有 upgrade 端点）。
   - UpstreamWithdrawn → 「上游已撤回，停留在 v{n}（快照）」只读提示。

8. **i18n**：借用按钮、tooltip、撤回/可升级提示文案（中英）。

## 实施切片（垂直切片）

- **S1 后端绑定放开 + 快照**：模型列 + 迁移 + bindVisibleTemplate + set/upgrade 写快照 + Load 兜底 + GetBinding 撤回状态 + 单测（借用 public / 借用私有 404 / 引擎不一致 400 / 撤回走快照 / 升级刷快照）。
- **S2 前端借用入口**：Market 借用按钮 + 选图 Dialog + i18n。
- **S3 前端提示**：可升级 / 上游已撤回 UI。

S1 可独立验证（curl 真实端点）；S2/S3 puppeteer 验证。

## 接口/数据结构变更

- DiagramSet 新增 3 快照列（向后兼容，默认空）。
- `DiagramParadigmBindingResponse` 新增 `upstream_withdrawn` / `snapshot_version_no`（增量，旧前端忽略）。
- 无新路由（复用 PUT/upgrade binding 端点）。

## 兼容性 / 回滚

- 列只增不减、谓词只放开不收紧、响应字段只增；旧数据（owned/system 绑定）行为不变。
- 回滚：还原谓词到 system/owned + 隐藏前端借用入口即可；快照列保留无害。

## 验证方案

- 单测：bindVisibleTemplate 放开 public、拒 private 他人范式；快照在 set/upgrade 写入；Load 兜底；撤回状态。
- 真实端点（隔离栈或 live 谨慎）：造 用户A public 范式 → 用户B 借用绑到 B 的同引擎图 → GET binding 显示 bound + 跟随；A unpublish → B Load 走快照 + GetBinding UpstreamWithdrawn；引擎不一致 → 400。
- puppeteer：Market 借用按钮 + Dialog 选图 + 图详情提示，0 console error。
- 数据完整性 141/45。
