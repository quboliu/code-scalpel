# 05 交付总结与闭环

## 文档信息

- Task ID: 202606192254-ua-cards-current-view-export
- 需求标题: UA Cards current-view source-aware 导出
- 日期: 2026-06-19
- 负责人: Worker C / Codex

## 变更说明

- `cardsExportPayloads.ts` 增加 active graph JSON / SVG helper，明确 `exportSource` 与 `exportScope`。
- Structural JSON 继续导出 current visible graph；Knowledge / Domain JSON 导出 full graph。
- Domain / Knowledge active source 缺 graph 时返回 `null`，菜单提示无数据，不再静默导出 structural。
- Knowledge / Domain SVG / PNG 由 graph 数据生成 clean SVG，避免 Header `useReactFlow` 读错 Knowledge 内层 provider。
- Onboarding guide 增加 active source 行。
- `ua-cards-export-menu.test.ts` 增加 source-aware focused tests。

## 改动文件

| 文件 | 说明 |
| --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsExportMenu.tsx` | 导出菜单接入 active source helper，Structural 才读取 ReactFlow 当前节点 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsExportPayloads.ts` | 新增 active export helper 与 payload metadata |
| `web/app/src/__tests__/codesets/ua-cards-export-menu.test.ts` | 覆盖 source-aware JSON / SVG 与 Domain fail-closed |
| `agentic/tasks/202606192254-ua-cards-current-view-export/*` | 本任务分析、设计、验证与交付记录 |

## 验收核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 JSON source-aware | 是 | `ua-cards-export-menu.test.ts` 断言三种 source 的 `exportSource/exportScope` |
| AC-2 Domain fail-closed | 是 | `buildCardsActiveGraphExport({ source: 'domain', domainGraph: null })` 返回 `null` |
| AC-3 SVG/PNG source-aware | 是 | Knowledge / Domain SVG helper 在空 structural nodes 下仍导出对应 graph |
| AC-4 Focused tests | 是 | `npx vitest run src/__tests__/codesets/ua-cards-export-menu.test.ts` 通过，11 tests |

## 已知限制

- 不做移动端专项。
- 不部署、不 push、不跑 compose。
- Domain 视图内部 drill-down 当前未传入导出菜单，本切片导出 full domain graph 的 clean SVG/PNG。
- `npx tsc --noEmit --pretty false` 暴露既有测试夹具类型问题，非本切片引入。

## 最终结论

本任务已闭环。代码已满足 current-view source-aware 导出语义，focused tests 已通过，可提交等待总控合并。
