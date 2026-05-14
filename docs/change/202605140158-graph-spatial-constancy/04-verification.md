# 04 部署与验证 · 空间恒常性

## 文档信息

- Task ID: 202605140158-graph-spatial-constancy
- 日期: 2026-05-14
- 关联文档: [03-design.md](03-design.md)
- 状态: **代码已就绪 + 等待用户浏览器症状级验证**

## 1. 实施切片与 commit

| 切片 | commit | 内容 |
| --- | --- | --- |
| 1/3 纯函数模块 | `5cc4c11` | `worldLayout.ts`（A2 嵌套区域坐标引擎）+ `lodPolicy.ts`（LOD + viewport culling）+ 16 个单测 |
| 2/3 集成 | `23df230` | useGraphState 持有 worldLayout；GraphRenderer 禁用 G6 layout、节点读固定 x/y；page.tsx 传 fixedPositions |
| 3/3 M1 重做 | `171c86f` | GraphRenderer zoomTo + onViewportChange；page.tsx viewport culling 驱动 LOD；三档按钮 = 飞到 zoom |

## 2. 代码级验证

| 项 | 命令 | 结果 |
| --- | --- | --- |
| TypeScript | `npx tsc --noEmit`（web/app） | ✅ Exit 0（三个切片各跑一次都通过） |
| worldLayout 单测 | `npx vitest run src/__tests__/lib/world-layout.test.ts` | ✅ 8/8（确定性、顺序无关、父子嵌套、区域不重叠、无 Package 兜底、孤儿节点） |
| lodPolicy 单测 | `npx vitest run src/__tests__/lib/lod-policy.test.ts` | ✅ 8/8（zoom→LOD 映射、round-trip、LOD 类型过滤、视口裁剪、maxNodes 截断） |
| 全套单测 | `npx vitest run src/__tests__/` | ⚠️ 47/48（剩 1 个 `shortenLabel` 长度断言是跨任务预存在失败，与本任务无关） |
| 后端 | — | 本任务后端 0 改动，无需 build |

## 3. 症状级验证（待用户在浏览器执行）

dev server（3010，跑 worktree 代码）会 Fast Refresh 自动加载。验证前建议硬刷新（Ctrl+Shift+R）。

| AC | 浏览器操作 | 期望可观测 | 状态 |
| --- | --- | --- | --- |
| AC-1 坐标恒常 | 在 city-map 模式连续做 20 次操作（滚轮缩放/拖拽平移/点击节点/切档），盯住某个具体节点 | 该节点相对其它节点的位置全程不变 | ⏳ |
| AC-2 视觉恒常 | 录屏：操作前后任取两个同时可见节点，看相对关系（谁在谁左上角） | 关系保持一致 | ⏳ |
| AC-3 连续缩放 | 鼠标滚轮在画布上滚动 | 平滑连续缩放，不是只能点三个按钮 | ⏳ |
| AC-4 LOD 生效 | 缩小到底 → 放大 | 缩小只剩 Package；放大 File 在所属 Package 区域内浮现；再放大 Function 在所属 File 子块内浮现 | ⏳ |
| AC-5 大图性能 | 打开 etcd 项目（4.5w 节点），缩放/平移 | 首屏 ≤ 3s；缩放平移不明显掉帧（viewport culling + maxNodes 截断生效） | ⏳ |
| AC-6 确定性 | 同一项目刷新两次，对比某节点位置 | 两次完全一致（B1 确定性算法） | ⏳ |
| AC-7 已交付能力无回归 | city-map 模式下试 M2 形状、M3 导航、M4 书签跳转、M7-A 时间滑块 | 全部可用；书签跳转/导航高亮在稳定坐标下更顺 | ⏳ |
| AC-8 旧体验可退 | URL 加 `?legacy=1` | 回到旧的"每次重排"体验，G6 layout 恢复 | ⏳ |

## 4. 已知限制 / 风险观察点

1. **后端镜像无关**：本任务后端 0 改动，docker server 不需要重建。
2. **首屏可能多一次 G6 重建**：colorMode 在挂载后从 legacy 翻到 city 时，GraphRenderer 会销毁并以"禁用 layout"重新 init 一次（layout 是 init-time 选项无法热切换）。功能正确，仅一次性开销。
3. **嵌套区域 v1 用统一网格单元**：同一 Package 内 File 子块取最大尺寸做统一单元，超大 Package（上千文件）可能区域偏大、留白多。design §8.3 已记为风险，后续可做自适应。
4. **viewport culling 节流**：用 rAF 合并 aftertransform 高频事件；若实测仍掉帧需进一步加距离/层级双重节流。
5. **maxNodes 截断**：cullToViewport 默认上限 1500，超出按到视口中心距离截断——极端密集区域会"只显示中心一圈"，属预期行为。
6. **预存在单测失败** `shortenLabel`：不阻塞本任务，建议另立 task 修。

## 5. 回滚

- 前端：URL `?legacy=1` 即时回退；或 unset `NEXT_PUBLIC_GRAPH_CITY_MAP_V2` 重新构建。
- `git revert 5cc4c11..171c86f` 三个 commit 即可完全回退，无 DB / schema 牵连。
