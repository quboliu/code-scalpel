# 02 现状分析

## 文档信息

- Task ID: 202606080141-asset-policy-catalog
- 需求标题: Asset Policy / Catalog Module 第一切片
- 日期: 2026-06-08
- 负责人: Codex

## 1. 当前实现位置

- `pkg/api/market/service.go`: Market 聚合各类 public 资产，按资产类型内联公共窗口谓词。
- `pkg/api/diagramset/service.go`: DiagramSet 拥有 `publicScopeWhere`、`visibleScopeWhere`、`CanEditDiagram`、Fork 公共源查询。
- `pkg/api/doccollection/service.go`: Document 以 `published_revision_id IS NOT NULL` 作为 public 判断，Fork 也内联该谓词。
- `pkg/api/diagramparadigm/service.go`: Diagram Paradigm 以 `visibility IN (public, system)` 判断可 fork 与 Market public。
- `internal/models/*`: 各资产类型对 public/system/builtin/private 的表达不一致。

## 2. 关键路径

1. Market 列表分别查询 DiagramSet / Document / Codeset / Skill / Diagram Paradigm。
2. DiagramSet 列表、详情、搜索、Fork 使用 public / visible / owner 谓词。
3. Document public 列表与 Fork 使用 published revision 作为公开快照。
4. Diagram Paradigm Fork 与 Market 使用 public/system 语义。

## 3. 调用链与重复规则

- DiagramSet public:
  - `pkg/api/diagramset/service.go`: `source_kind = builtin OR published_version_no IS NOT NULL`
  - `pkg/api/market/service.go`: 同构谓词重复一份
- Document public:
  - `pkg/api/doccollection/service.go`: `published_revision_id IS NOT NULL`
  - `pkg/api/market/service.go`: 同构谓词重复一份
- Codeset public:
  - `pkg/api/market/service.go`: `visibility = public`
- Skill public:
  - `pkg/api/market/service.go`: `visibility IN (public, system) AND status = active`
- Diagram Paradigm public/fork:
  - `pkg/api/market/service.go`: `visibility IN (public, system) AND status = active`
  - `pkg/api/diagramparadigm/service.go`: Fork 再次手动判断 public/system

## 4. 已知问题

- **Shallow Module**: 调用方要知道每类资产如何表达公共窗口，Interface 接近 Implementation。
- **Locality 不足**: ADR 0013 的资产策略没有代码上的集中归宿。
- **测试表面偏散**: 现有测试覆盖各 service 行为，但缺少“资产策略本身”的集中矩阵测试。

## 5. 影响上下游

- 上游: `internal/models` 的字段语义、ADR 0013 的领域约束。
- 下游: Market、资产模块、Fork、Composer 候选、未来 Bucket / Market / 资产模块统一。

## 6. 现状结论

候选 2 符合 deepening 条件。Deletion test：删除各 service 内的可见性 helper 后，复杂度不会消失，只会散回更多调用方；因此需要一个拥有资产策略 Interface 的 Module。第一切片应先集中谓词与状态判断，不接管查询编排和 DTO。
