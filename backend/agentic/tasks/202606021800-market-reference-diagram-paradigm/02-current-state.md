# 02 现状分析

task: 202606021800-market-reference-diagram-paradigm

## 核心结论

Reference 的「机制层」**已存在**——DiagramSet↔图范式绑定（ADR 0014 §一 §6，task Slice 3）已实装版本指针、引擎校验、可升级检测、Draw 消费。Reference v1 不是从零造，而是**放开可见性闸门 + 加快照兜底 + 加 Market 借用入口**。

## 关键路径与定位

### 数据模型
- `internal/models/diagram_set.go:102-105`：`BoundDiagramTemplateVersionID *uuid.UUID`（已有绑定列，NULL=未绑）。
- `internal/models/diagram_template.go`：DiagramTemplate（OwnerID / Visibility system|private|public / Engine 必填 / DefaultVersionID）+ DiagramTemplateVersion（BodyMarkdown 真源）。

### 绑定服务 `pkg/api/diagramparadigm/binding_service.go`
- `findOwnedDiagramSet`（:58）：图 owner 隔离 + 拒 builtin。**保持不变**。
- `findVisibleTemplate`（service.go:48）：谓词 `visibility='system' OR owner_id=userID`。**← 关键闸门：排除了他人 public 范式，Reference 要在此放开。**
- `findVisibleTemplateVersionByID`（:78）：经 findVisibleTemplate 取版本 + 头表。
- `SetDiagramParadigmBinding`（:135）：解绑 / 绑定（引擎一致硬校验 :160）。**← 要在绑定成功后写快照。**
- `UpgradeDiagramParadigmBinding`（:172）：升级到 DefaultVersionID。**← 升级后要刷新快照。**
- `GetDiagramParadigmBinding`（:116）：返回 Bound/Version/Template/CanUpgrade（:124 版本失效返回未绑而非 500）。**← 要补「上游已撤回（snapshot-only）」状态。**
- `buildBindingResponse`（:94）：CanUpgrade = `DefaultVersionID != nil && != 当前版本`。**已满足 Q2 可升级检测**，放开可见性后对 public 范式自动生效。
- `LoadBoundParadigmBody`（:214）：drawchat 消费，live 版本 + 引擎双校验；版本/模板失效则「安静忽略」。**← 要加快照兜底分支（失效时回落快照）。**

### 路由 `pkg/api/diagramparadigm/handler.go`
- 已有 `GET/PUT /diagrams/:id/paradigm`（binding）+ `POST .../upgrade`。Market 借用复用 PUT（前端传 public 范式的 default_version_id）。

### Market `pkg/api/market/service.go`
- `listPublicDiagramParadigms`（:256，本 session 刚改为含 system）→ `diagramParadigmToAsset`（:272）输出 Kind/ID/Title/Engine/OwnerID。**借用需要范式的 default_version_id**——Asset 当前未带；前端借用时可二次 fetch 范式详情拿 default_version_id，或在 Asset 补字段（设计定）。

### 前端
- `web/app/src/app/(dashboard)/market/page.tsx`：Market 卡片 Fork 按钮（:172-205），diagram_paradigm 已支持 fork。**← 加「借用」按钮 + 选图 Dialog。**
- 图详情绑定区（DiagramParadigmWorkspace / DiagramDetailDrawer 一带）：已有绑定/升级 UI（Slice 3）。**← 补「上游已撤回」提示。**

## 已实装可直接复用（无需改）
- 引擎一致硬校验（防漂移）。
- CanUpgrade 检测逻辑。
- drawchat 消费链路（LoadBoundParadigmBody / LoadParadigmVersionBody + 防漂移 prompt）。
- 版本失效优雅降级（返回未绑/不注入，不 500）。

## 缺口（Reference v1 待补）
1. 可见性闸门：binding 路径放开到 `visibility IN ('system','public') OR owner_id`（仅 binding/load，**不动** findMutableTemplate——借用不可编辑）。
2. 快照列：DiagramSet 加 body 快照 + 引擎 + 版本号，set/upgrade 写入。
3. Load 兜底：live 失效 → 回落快照（仍引擎校验）。
4. GetBinding 撤回状态：live 不可见但有快照 → Bound=true + UpstreamWithdrawn 标志。
5. Market 借用入口 + 选图 Dialog + 撤回提示 UI + i18n。

## 上下游影响
- drawchat 消费：兜底分支让借用范式在上游撤回后仍注入，不回归。
- fork 不受影响（独立路径）。
- 既有 owned/system 绑定行为不变（谓词只增不减）。
