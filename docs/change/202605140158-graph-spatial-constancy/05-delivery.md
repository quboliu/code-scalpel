# 05 交付总结与闭环 · 空间恒常性

## 文档信息

- Task ID: 202605140158-graph-spatial-constancy
- 任务分级: P 级
- 日期: 2026-05-14
- 状态: **代码已就绪 + 等待用户浏览器症状级验证**（不写"可发布"）
- 关联文档: [03-design.md](03-design.md) · [04-verification.md](04-verification.md) · [commands.md](commands.md)

## A. 变更说明

### A.1 改了什么

把图谱模块的坐标语义从"每次操作都重新跑 layout"改成"**固定世界坐标 + 视口变换**"，落地空间恒常性。三个切片：

| 切片 | commit | 内容 |
| --- | --- | --- |
| 1/3 | `5cc4c11` | `worldLayout.ts` A2 嵌套区域坐标引擎 + `lodPolicy.ts` LOD/culling + 16 单测 |
| 2/3 | `23df230` | useGraphState 持有 worldLayout；GraphRenderer 禁 G6 layout、读固定 x/y；首屏只 fit 一次 |
| 3/3 | `171c86f` | M1 重做：zoomTo + onViewportChange + viewport culling 驱动连续缩放 LOD |

### A.2 为什么这么改

空间恒常性是地图心智最核心的一条——节点绝对位置不变，用户的空间记忆可复用。旧实现把"布局"当成"渲染的一部分"，每次操作重排，等于"每次操作重新发一张牌"。详见 03-design §1–§3。

### A.3 改动文件

**前端新增**：
- `_lib/worldLayout.ts`、`_lib/lodPolicy.ts`
- `__tests__/lib/world-layout.test.ts`、`__tests__/lib/lod-policy.test.ts`

**前端修改**：
- `components/kg-graph/useGraphState.ts`（loadData 算一次 worldLayout；新增 worldLayout 字段）
- `components/kg-graph/GraphRenderer.tsx`（fixedPositions / onViewportChange / zoomTo / 禁 layout / 首屏 fit 一次）
- `components/kg-graph/index.ts`（导出 ViewportInfo）
- `app/(dashboard)/codesets/[id]/graph/page.tsx`（viewportInfo 状态、cityRenderData culling、handleZoomLevelChange、handleViewportChange）

**后端**：0 改动（B1 决策）。

### A.4 配置 / 接口 / 数据变更

- 配置：无新增（沿用 `NEXT_PUBLIC_GRAPH_CITY_MAP_V2` flag + `?legacy=1` 退路）。
- 接口：无。
- 数据库：无（B1 前端确定性算法；B2 后端持久化留为后续独立 task）。

### A.5 回滚预案

- `?legacy=1` 即时回退到旧"每次重排"体验。
- `git revert 5cc4c11..171c86f` 完全回退，无 DB / schema 牵连。

### A.6 已知限制

1. colorMode 挂载后翻转会触发 GraphRenderer 一次性重建（layout 是 init-time 选项）。
2. 嵌套区域 v1 用统一网格单元，超大 Package 留白偏多。
3. cullToViewport `maxNodes` 默认 1500，极密集区域会按距视口中心截断。
4. `shortenLabel` 预存在单测失败（跨任务遗留，不阻塞）。

## B. 闭环验收

### B.1 需求完成度（对 03-design §2.5 AC 表）

| AC | 描述 | 状态 |
| --- | --- | --- |
| AC-1 | 坐标恒常 | ✅ 代码级（loadData 后 worldLayout 永不重算）/ ⏳ 待浏览器验证 |
| AC-2 | 视觉恒常 | ✅ 代码级（G6 layout 禁用，节点读固定 x/y）/ ⏳ 待录屏 |
| AC-3 | 连续缩放 | ✅ 代码级（G6 zoom-canvas 原生 + zoomTo）/ ⏳ 待浏览器 |
| AC-4 | LOD 生效 | ✅ 代码级（lodLevelForZoom + cullToViewport）/ ⏳ 待浏览器 |
| AC-5 | 大图性能 | ✅ 代码级（viewport culling + maxNodes 截断）/ ⏳ 待 etcd 实测 |
| AC-6 | 确定性 | ✅ 单测已证（world-layout 顺序无关 + 确定性两条用例通过） |
| AC-7 | 已交付能力无回归 | ✅ 代码级（M2/M3/M4/M7-A 接口未动）/ ⏳ 待浏览器 |
| AC-8 | 旧体验可退 | ✅ 代码级（colorMode!=='city' 时全部走旧路径）/ ⏳ 待浏览器 |

**结论**：AC-6 单测层面已闭环；其余 7 项代码级满足，依赖用户浏览器症状级验证。**不能写"可发布"**。

### B.2 验证证据

- 代码级（已取得）：`tsc --noEmit` Exit 0 ×3；`world-layout` 8/8、`lod-policy` 8/8；全套 47/48（剩 1 预存在）；3 commit 已 push。
- 症状级（待用户）：04-verification §3 的 AC-1~AC-8 浏览器操作清单。

### B.3 遗留问题

1. 嵌套区域自适应尺寸（超大 Package 留白）——增量优化。
2. B2 后端坐标持久化（Neo4j layout_x/layout_y）——单独立 task。
3. viewport culling 若实测掉帧需加双重节流。
4. `shortenLabel` 单测——独立 task 修。

### B.4 上线建议

- 不建议直接上生产——8 项 AC 中 7 项缺症状级证据。
- 建议：dev/staging 用 `?city_map=1` 内测，按 04-verification §3 逐条打勾，重点测 etcd 4.5w 节点的性能（AC-5）。

### B.5 后续待办

| 优先级 | 项 |
| --- | --- |
| P0 | 8 项 AC 浏览器症状级取证（尤其 AC-5 大图性能） |
| P1 | B2 后端坐标持久化（跨设备/跨用户恒常）单独立 task |
| P2 | 嵌套区域自适应尺寸 |
| P2 | `shortenLabel` 单测修复 |
| P3 | culling 双重节流（若实测需要） |

### B.6 闭环签字

- 代理签字：3 切片 commit + push，worldLayout/lodPolicy/集成/M1 重做全部落地，01–05 文档齐（01/02 折叠进 03 per 用户"一篇"要求）。
- 用户签字：⏸ 待浏览器症状级验证。
