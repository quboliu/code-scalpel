# 05 交付总结与闭环

## 文档信息

- Task ID: 202606191046-ua-cards-container-zoom-auto-expand
- 需求标题: Cards container 缩放自动展开
- 日期: 2026-06-19
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 新增 `cardsContainerViewport.ts`，用 React Flow viewport + canvas bounds 计算视口内 container。
- `CardsGraphCanvas` 为 flow wrap 增加 ref，并把 bounds 传给 viewport move callback。
- `CardsGraphView` 增加 layer container zoom auto-expand/hysteresis：
  - zoom > 1.0 自动展开视口内 collapsed container。
  - zoom < 0.6 收起本轮 auto-expanded container。
  - 手动收起的 container 不会在同一高 zoom 阶段被立即重开。
  - 手动展开的 container 不计入 auto-expanded，不会被 auto-collapse 误收。
- 新增 `ua-cards-container-viewport.test.ts` 覆盖 viewport 几何判断。

### 2. 为什么这么改

- UA 原生 container 规格要求 zoom 到近视角时自动展开视口内容器，并通过 hysteresis 避免缩放抖动。
- 该能力能减少 layer package 图中的重复点击，让用户在探索大图时自然从 container 层进入 package 层。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsContainerViewport.ts` | 新增 | container viewport 几何 helper |
| `web/app/src/__tests__/codesets/ua-cards-container-viewport.test.ts` | 新增 | helper 单元测试 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphCanvas.tsx` | 修改 | 传递 flow bounds 给 viewport callback |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 修改 | zoom auto-expand 状态机 |
| `agentic/tasks/202606191046-ua-cards-container-zoom-auto-expand/*` | 新增 | 任务文档与命令记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。

#### 4.2 接口变更

- 是否有: 无后端接口变更。

#### 4.3 数据变更

- 是否有: 仅前端组件内部 callback 形态变化。
- 详情: `onViewportMoveStart/onViewportMove` 增加 optional `CardsViewportBounds` 参数。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要，属于 Cards 前端交互行为变更。

#### 5.2 回滚方式

1. 回滚本任务 commit。
2. 重新执行 `scripts/deploy-frontend-cached.sh`。
3. 验证 container 手动展开、搜索 badge、Cards 基础缩放仍正常。

### 6. 已知限制

- 手动展开保留逻辑已在状态机中实现，但本轮未单独做浏览器脚本验证。
- 该任务只实现 UA zoom trigger，不解决 Stage 1/Stage 2 container 布局闭环问题。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| zoom > 1.0 自动展开 | 完成 | 视口内 container 自动展开 |
| zoom < 0.6 自动收起 | 完成 | auto-expanded container 被收起 |
| 手动控制保留 | 完成 | 手动展开不进入 auto set，手动收起加入 manual-collapsed guard |
| 3000 部署 | 完成 | `codescalpel-frontend` 已重建并启动 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | 浏览器验证 `zoomedIn.expanded=2` |
| AC-2 | 满足 | 浏览器验证 `zoomedOut.expanded=0` |
| AC-3 | 满足 | 状态机区分 auto/manual refs |
| AC-4 | 满足 | 聚焦测试、全量测试、生产构建、3000 冒烟通过 |

### 9. 验证证据汇总

- `npm test -- ua-cards-container-viewport.test.ts ua-cards-container-search.test.ts ua-cards-layer-containers.test.ts`: 3 个文件 11 个用例通过。
- `npm test`: 71 个文件 316 个用例通过。
- `npm run build`: 通过，仅有既有 lint warning。
- `scripts/deploy-frontend-cached.sh`: 通过，frontend 容器重建启动。
- `frontend-verify`: Shared Packages zoom-in 后 expanded=2，zoom-out 后 expanded=0，console error 为 0。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| Stage 1/Stage 2 container 布局闭环未做 | 展开后仍可能有布局不够 UA 的问题 | 否 | 下一轮作为主线重构任务 |
| 既有 lint warning 仍存在 | 构建输出较长 | 否 | 单独任务清理 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 是。
- 发布条件: 已满足。
- 灰度建议: 无需灰度，已部署 live 前端。
- 监控观察点: 缩放手感、container 展开数量、console error。

### 12. 后续待办

- 按 worktree 并行推进：
  - `KnowledgeInfoPanel` 可点击关系详情。
  - `FileExplorer` 搜索与当前选中态。
  - Louvain community fallback。
- 中期主线: Stage 1/Stage 2 container 布局闭环。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
