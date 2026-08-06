# 03 方案设计

## 文档信息

- Task ID: 202606192254-ua-cards-current-view-export
- 需求标题: UA Cards current-view source-aware 导出
- 日期: 2026-06-19
- 负责人: Worker C / Codex

## 设计目标

- active source 是导出行为的单一决策入口。
- Structural 导出 current visible graph；Knowledge / Domain 导出 full graph。
- Domain 无 native graph 时 fail-closed，不导出 structural。
- SVG/PNG 对 Knowledge / Domain 由 graph 数据生成 clean SVG，避免 Header `useReactFlow` provider 错读。

## 候选方案

| 方案 | 描述 | 是否采用 |
| --- | --- | --- |
| A | 继续在菜单里分支，缺数据 fallback Structural | 否，语义风险仍存在 |
| B | helper 接收 `source` 和三类 graph，返回 source-aware payload / SVG；缺 active graph 返回 null | 是 |
| C | 改 `CardsGraphView` 为每个 canvas 暴露 ref / ReactFlow instance | 否，触碰范围大，易与其他 worker 冲突 |

## 最终方案

- 在 `cardsExportPayloads.ts` 新增 active export helper。
- JSON helper 返回 `{ filename, payload }`；payload 包含 `exportSource` 与 `exportScope`。
- SVG helper 根据 source 选择：
  - Structural: 使用当前 ReactFlow nodes/edges。
  - Knowledge: 将 full knowledge graph 映射为 exportable nodes/edges，并复用 clean SVG。
  - Domain: 将 full domain graph 节点/边映射为 exportable nodes/edges，并复用 clean SVG。
- `CardsExportMenu` 只负责收集当前 structural ReactFlow 可见图与 active graph 数据，缺数据提示 `noGraphData`。
- Onboarding guide 增加 active source 行。

## 实施切片

| 编号 | 切片 | 类型 | 验证 |
| --- | --- | --- | --- |
| S-1 | JSON source-aware helper | AFK | helper tests |
| S-2 | SVG source-aware helper | AFK | helper tests |
| S-3 | 菜单接线与 guide source | AFK | existing export tests |

## 兼容性

- Structural JSON 保持原有节点/边内容，并额外增加 metadata 字段。
- Knowledge / Domain JSON 保持原有 `kind`、stats、nodes、edges、tour，并额外增加 metadata 字段。
- 无后端接口、数据库、配置或部署变更。

## 验证方案

- 运行 `npx vitest run src/__tests__/codesets/ua-cards-export-menu.test.ts`。

## 回滚方案

revert 本任务 commit 后恢复旧导出行为。回滚不会影响持久化数据，但 current-view 导出语义问题会重新出现。
