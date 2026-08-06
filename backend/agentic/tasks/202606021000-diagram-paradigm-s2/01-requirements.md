# 01 需求分析：图范式 Slice 2 后端

## 背景

ADR 0014 §一 定义「图范式（Diagram Paradigm）」为 engine-bound 的画图方法论实体，与写作范式（DocumentTemplate）正交、独立模型。Slice 2 实装后端模型 + CRUD + 蒸馏，为后续绑定（S2b/S3）和 Draw agent 消费（S3）打基础。

## 目标

1. 新建 `DiagramTemplate` + `DiagramTemplateVersion` 模型（独立于 `DocumentTemplate` 表）。
2. 实装图范式 CRUD API（List/Get/Create/CreateVersion/SetDefault/Archive）。
3. 实装蒸馏端点（`POST /diagram-paradigms/distill`），强校验所有源图与目标 engine 一致。
4. 最小 `api.ts` 类型 + 方法（UI 留 S2b）。
5. 单测覆盖 CRUD owner 隔离 + distill 同引擎校验（跨引擎 → 400）。

## 非目标

- 前端 UI 组件（留 S2b）
- DiagramSet 绑定字段（留 S3）
- Draw agent 消费图范式（留 S3）
- Market + fork（留 S4）

## 验收条件

- `go build ./...` 零错误
- `go test ./pkg/api/diagramparadigm/...` 全部通过
- `npx tsc --noEmit` 零错误
- engine 必填校验、distill 跨引擎 → 400 均有单测覆盖
