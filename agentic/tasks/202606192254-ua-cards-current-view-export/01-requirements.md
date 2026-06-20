# 01 需求分析

## 文档信息

- Task ID: 202606192254-ua-cards-current-view-export
- 需求标题: UA Cards current-view source-aware 导出
- 日期: 2026-06-19
- 负责人: Worker C / Codex
- 关联需求/工单: 总控 task `202606192243-ua-cards-full-parity-no-mobile`

## 需求背景

UA Cards 有 Structural、Knowledge、Domain 三种 active view。导出必须尊重当前视图语义，不能在 Knowledge / Domain 下静默使用 Structural fallback。主线审计指出：Structural JSON 是当前 ReactFlow 可见图，Knowledge / Domain JSON 是完整 graph；JSON payload 必须声明 full graph 还是 current visible graph；SVG/PNG 不能误读外层 ReactFlow provider。

## 目标

- Structural JSON 导出当前 ReactFlow visible graph，并声明 `exportScope=current-visible-graph`。
- Knowledge / Domain JSON 导出完整 graph，并声明 `exportScope=full-graph`。
- Domain active view 没有 native domain graph 时，导出应 fail-closed 提示无数据，不能静默导出 Structural。
- SVG / PNG 导出按 active source 选择语义图数据；Structural 才读外层 ReactFlow 当前可见图。
- Markdown / guide 补 active source 标识。
- 增加 focused tests 覆盖 source-aware JSON / SVG 语义。

## 非目标

- 不做移动端专项适配。
- 不改 navigation / details / search。
- 不部署、不 push、不跑 compose。
- 尽量不改 `CardsGraphView.tsx`；本切片不接入 Domain 内部 drill-down detail 状态。

## 用户故事

1. 作为图谱用户，我希望 Structural view JSON 导出当前屏幕可见图，以便保存当前探索状态。
2. 作为图谱用户，我希望 Knowledge view JSON 导出完整知识图，以便完整复核知识关系。
3. 作为图谱用户，我希望 Domain view JSON 在没有 native graph 时明确失败，以便避免拿到错误的结构图。
4. 作为图谱用户，我希望 SVG/PNG 与 active source 一致，以便图片不会导成错误视图。
5. 作为维护者，我希望 payload 明确 scope，以便后续集成和审计能判定语义。

## 影响范围

- `CardsExportMenu.tsx`
- `cardsExportPayloads.ts`
- `ua-cards-export-menu.test.ts`
- task 文档与 commands 记录

## 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| Header export menu 读取错 ReactFlow provider | Knowledge / Domain SVG/PNG 导出错图 | Knowledge / Domain 使用 graph 数据生成 clean SVG，不读 provider |
| Domain 无 native graph 时 fallback | 用户下载错误 JSON | active source helper 返回 null 并提示无数据 |
| 并行 worker 改相邻文件 | 合并冲突 | 限定 write scope，不 revert 他人改动 |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | JSON source-aware | 三种 source payload 都声明 `exportSource` 与 `exportScope` |
| AC-2 | Domain fail-closed | Domain source 无 graph 时不会返回 Structural payload |
| AC-3 | SVG/PNG source-aware | Knowledge / Domain SVG helper 不依赖外层 ReactFlow 节点 |
| AC-4 | Focused tests | 导出测试通过 |

## 结论

进入现状分析与方案设计，无阻塞。
