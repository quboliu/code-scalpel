# 验证记录

- Task ID: 202606300334-diagram-ir-drawio-phase1

## 自动化验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| diagramir 单测 | `go test ./pkg/diagramir/...` | 通过 |
| touched packages 单测 | `go test ./pkg/diagramir/... ./pkg/agent/tools/drawtools ./pkg/api/drawchat ./pkg/api/diagramset ./internal/bootstrap` | 通过 |
| 全仓编译 | `go build ./...` | 通过 |

## 关键测试覆盖

- `pkg/diagramir` golden case：
  - 10 节点 flowchart，含 decision、db、component、actor、note、两个 group。
  - label 覆盖 `&`、`<`、`"`。
  - 执行 `ParseAndValidateIR → Layout → RenderDrawio`。
  - 断言输出可被 `encoding/xml` 解析。
  - 断言每个 vertex 都有 `<mxGeometry ... as="geometry"/>` 子元素，宽高非零，坐标 pair 不重复。
  - 断言没有 `geometry="` 属性。
  - 断言特殊字符被 XML attribute escaping。
- `ParseAndValidateIR`：
  - 缺失 edge target 会返回包含 `edges[0].to` 的 actionable error。
  - unknown type/direction/shape/kind/dir 会按设计归一化。
- `drawtools`：
  - fake LLM 第一次输出坏 IR，第二次按错误修复；断言 repair path 调用两次，并最终返回 `source` + `ir`。
  - drawio cheatsheet 不再走 raw XML 示例路径。
- `diagramset`：
  - IR 在 Create / Update / CreateVersion 中持久化并同步主表 latest cache。
- `bootstrap`：
  - seed/迁移相关测试通过，确认新增模型字段不破坏系统图 seed。

## 失败与修复记录

1. `go test ./pkg/diagramir/...` 首次失败：DOT cluster id 拼接成 `cluster_"id"`，Graphviz parse 报语法错。已改为整体 quoted `subgraph "cluster_id"`。
2. touched package 首次测试失败：drawtools 测试断言过严，把禁止语句中的 `<mxfile>` 当成 raw prompt。已改为检查旧 prompt 标记。
3. `go test ./internal/bootstrap` 首次失败：测试手写 schema 缺 `diagram_sets.ir`。已补测试表结构。

## 症状级验证边界

本任务按用户约束不部署、不改前端。已完成后端构造级验证：renderer 产出的 mxXML 可被 XML parser 解析，并通过结构断言保证节点几何永远是子元素。真实浏览器画布可见/可选/可注释验证需在后续允许部署或本地前端联调时执行。
