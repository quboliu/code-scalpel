# 05 交付总结与闭环

## 文档信息

- Task ID: 202606191025-ua-cards-container-search-propagation
- 需求标题: Cards container 搜索命中传播
- 日期: 2026-06-19
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- container node data 新增 `childNodeIds` 和 `searchHitCount`。
- 新增 `cardsContainerSearch.ts`，集中处理 collapsed container search hit propagation、container child 查找、file/symbol/package 到 package node 的投影。
- `CardsGraphView` 现在会在 structural layer view 下把 hidden child package 命中传播到 collapsed container。
- `ContainerCard` 显示搜索命中数量徽标，并暴露 `data-search-hit-count` 供真实页面验证。
- 搜索结果显式 reveal package 时，如果目标 package 位于 collapsed container 内，会只展开对应 container，保证 selection 不被可见性保护逻辑清掉。
- 修复 `CardsLayerLegend` 既有失配：active layer 置前、最多显示 3 个 layer item、其余显示 `+N`。

### 2. 为什么这么改

- UA 的语义是 search overlay 使用 container 聚合命中，而不是把 hidden child node 塞回画布。
- collapsed container 是当前可见拓扑的一部分，隐藏 child 的命中需要由 container 承接，用户才知道命中落在哪个区域。
- file/symbol 命中如果不先归属 package，会漏掉“搜索命中隐藏 package 内部符号，但 layer view 只显示 package/container”的场景。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsContainerSearch.ts` | 新增 | container search projection 纯逻辑 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts` | 修改 | node data 增加 container search 字段 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsLayerContainers.ts` | 修改 | container data 输出 `childNodeIds` |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 修改 | 搜索命中传播、显式 reveal 展开目标 container |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsNodes.tsx` | 修改 | container 搜索命中徽标 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsLayerLegend.tsx` | 修改 | 修复 active/compact 行为 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css` | 修改 | container hit badge 样式 |
| `web/app/src/__tests__/codesets/ua-cards-container-search.test.ts` | 新增 | 纯逻辑测试 |
| `web/app/src/__tests__/codesets/ua-cards-layer-containers.test.ts` | 修改 | 验证 container child 映射 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。

#### 4.2 接口变更

- 是否有: 无后端接口变更。

#### 4.3 数据变更

- 是否有: 有前端运行时数据结构变更。
- 详情: `CardsNodeData` 增加 `childNodeIds?: string[]` 和 `searchHitCount?: number`。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要，属于 Cards 前端可视化行为变更。

#### 5.2 回滚方式

1. 回滚本任务 commit。
2. 重新执行 `scripts/deploy-frontend-cached.sh`。
3. 重新跑 Cards 页面冒烟。

### 6. 已知限制

- 搜索输入过程按 UA 语义不自动展开 container；只有用户显式 reveal package 时才展开目标 container。
- container search count 是 package 级投影数量，不是符号总命中数量。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| collapsed container 汇总命中 | 完成 | hidden child package 命中会投影到 container |
| file/symbol 命中传播 | 完成 | 搜索结果先投影到 package node id，再参与 container count |
| container 显示命中数量 | 完成 | `ContainerCard` 显示徽标并暴露 DOM 属性 |
| 显式 reveal package 展开目标 container | 完成 | reveal 前根据 childNodeIds 找到 container 并展开 |
| 3000 部署 | 完成 | `codescalpel-frontend` 已重建并启动 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | 聚焦测试 + 浏览器验证 `hitCounts=[3,0]` |
| AC-2 | 满足 | 纯逻辑 helper 覆盖 container child 查找，GraphView reveal 接入 |
| AC-3 | 满足 | `npm test`、`npm run build`、3000 Puppeteer 冒烟通过 |

### 9. 验证证据汇总

- `npm test -- ua-cards-container-search.test.ts ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx`: 4 个文件 19 个用例通过。
- `npm test`: 70 个文件 313 个用例通过。
- `npm run build`: 通过，仅有既有 lint warning。
- `scripts/deploy-frontend-cached.sh`: 通过，frontend 容器重建启动。
- `frontend-verify`: Shared Packages 搜索 `routine`，2 个 collapsed container 中 1 个显示 count 3，console error 为 0。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 既有 lint warning 仍存在 | 构建输出较长 | 否 | 单独任务清理 hooks/a11y warning |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 是。
- 发布条件: 已满足。
- 灰度建议: 无需灰度，已部署 live 前端。
- 监控观察点: Cards 搜索输入响应、container badge 是否误报、console error。

### 12. 后续待办

- 继续 UA 对标下一项：container/pathfinder 或 knowledge producer 相关剩余能力。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
