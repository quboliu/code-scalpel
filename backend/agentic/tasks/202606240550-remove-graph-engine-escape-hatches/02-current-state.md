# 02 现状分析

## 文档信息

- Task ID: 202606240550-remove-graph-engine-escape-hatches
- 需求标题: 删除 graph `_legacy` / `_v2` 逃生口
- 日期: 2026-06-24
- 负责人: Codex

## 1. 决策上下文

相关决策：

- ADR 0021：前端 graph 不应在浏览器关键路径现场布局；布局应作为后端预计算事实被消费。
- ADR 0023：MapLibre 是最终图谱地图底盘，React Flow / G6 退役另案处理。
- ADR 0027：正式 Graph View Variant 只在同一路由 `/codesets/[id]/graph` 下用 `view=map|cards` 表达；`engine=rf/g6` 是隐藏调试/逃生口，不进入正式用户视图语义。

当前 R2 正是在 ADR 0027 的“后续清理旧 `engine=rf/g6`”。

## 2. 当前入口

`web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` 当前行为：

- 缺省或 `view=map`：加载 `./map/_map/MapLibreView`。
- `view=cards`：加载 `./cards/CardsGraphPage`。
- `engine=rf`：加载 `./_v2/V2GraphPage`。
- `engine=g6`：加载 `./_legacy/LegacyGraphPage`。

这让旧 engine 仍是 graph route 的外部 interface，即使 UI 导航不展示。

## 3. 旧目录规模

| 目录 | 文件数 | 大小 | 角色 |
| --- | ---: | ---: | --- |
| `_legacy/` | 32 | 352K | G6 city-map + 深度功能旧页面 |
| `_v2/` | 35 | 368K | React Flow graph 页面旧实现 |

## 4. 引用面

### 4.1 `_v2`

`_v2` 活引用主要来自：

- `graph/page.tsx` 的 dynamic import。
- `_v2` 自身内部 import。
- 历史任务文档和 onboarding / user guide 中的描述。

没有发现正式代码从 `_v2` 目录复用 Module。可以整体删除。

### 4.2 `_legacy`

`_legacy` 页面本身可删除，但 `_legacy/lib` 中有 4 个基础 Module 被正式代码继续 import：

- `types.ts`
- `worldLayout.ts`
- `lodPolicy.ts`
- `zoomLevels.ts`

外部消费者：

- `web/app/src/components/kg-graph/GraphRenderer.tsx`
- `web/app/src/components/kg-graph/useGraphState.ts`
- `web/app/src/__tests__/lib/graph-types.test.ts`
- `web/app/src/__tests__/lib/world-layout.test.ts`
- `web/app/src/__tests__/lib/lod-policy.test.ts`

这些 Module 的删除测试不成立：删掉后复杂度不会消失，而会在 `components/kg-graph` 和测试里重现。因此它们仍有正式价值，只是 seam 放错了位置，不能继续藏在 `_legacy`。

## 5. 依赖判断

- `@xyflow/react` 不能删除：Cards graph 仍在使用。
- `@antv/g6` 不能删除：`KGGraphRenderer` 与文件图仍在使用。
- `elkjs`、`graphology`、`d3-force` 不能在本任务中删除：Cards 视图仍有引用。

## 6. 文档漂移

需要更新的现役文档：

- `docs/access-pages.md`
- `docs/guides/knowledge-graph-user-guide.md`
- `docs/onboarding/前端篇.md`
- `docs/面试专区/05-图谱地图、MapTile与UA Cards可视化.md`
- `docs/面试专区/12-前端架构与工作台体验.md`

可保留：

- `agentic/tasks/**` 历史任务记录。
- `docs/onboarding/_codex-review.md` 历史 review。

## 7. 结论

R2 不能只是删除两个目录。正确顺序是：

1. 先把仍有正式消费者的 KG graph 基础 Module 搬到 `web/app/src/lib/kg-graph/`。
2. 更新正式消费者和测试 import。
3. 删除 `_legacy/`、`_v2/`。
4. 收窄 graph dispatcher interface，只保留 `view=map|cards`。
5. 更新现役文档并验证。
