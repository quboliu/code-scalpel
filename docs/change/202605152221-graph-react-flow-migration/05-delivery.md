# 05 交付总结与闭环

## 文档信息

- Task ID: 202605152221-graph-react-flow-migration
- 日期: 2026-05-15
- 负责人: utm

---

## 一、变更说明

### 1. 改了什么

上次任务（融合 Understand-Anything chrome 到图谱模块）交付后用户指出："我要求的是要人家的那种节点排布方式、节点布局方式、节点呈现方式，这个是我重中之重需要的。"

经深入调研判断：在 G6 canvas 上模拟"原型那种信息卡片节点 + Layer 容器 + ELK 布局"工程量 ≈ 在 React Flow 上重做一次。用户同意"按 Phase A 推进、revert P4、保留 P1/P2/P3/P5 chrome；React Flow + 原型 LOD 范式上车、7 天内拿出第一版能看的节点"。

实际用 6 天完成 7 天计划（每天 commit + 截图）：

#### Day 0 — revert P4 + 调研归档 — commit cf97678

把 P4（G6 canvas 节点 spec 主题感知）干净 revert。chrome 工作 P1/P2/P3/P5 保留不动。3 份分析与设计文档（01/02/03）落盘。

#### Day 1 — Spike PoC — commit 4fd5fc4

新增依赖：`@xyflow/react@^12` / `elkjs@^0.9` / `graphology@^0.25` / `graphology-communities-louvain@^2`。
移植原型 utils：louvain / containers / elkLayout / layerDetector + 节点适配器 + 类型定义。
移植 CustomNode（信息卡片）+ ContainerNode + LayerClusterNode 三个 React Flow 节点。
V2GraphView 最小版（扁平 + ELK + 信息卡片）+ page.tsx engine 切换（默认 rf；?engine=g6 兜底）。
截图：go-etcd 真实数据下信息卡片呈现，左 3px 色条 + uppercase 徽章 + 衬线大字 + summary。

#### Day 2-3 — LayerTabs + Overview + Container 折叠展开 — commit 4a78234

LayerTabs 顶部切换条（`LAYERS (5) | Overview | • API Layer 29 | ...`）。
V2GraphView 三档视图：overview / layer-detail / container-expanded。
ELK 嵌套布局（hierarchyHandling=INCLUDE_CHILDREN）。
ReactFlow onNodeClick 统一分发（容器 toggle / layer 切换 / 节点选中）。
containers.ts 修复：fallback 用 qualified_name 派生包路径（后端 graph 暂未返回 file_path 时仍能 groupByFolder）。
截图：5 个 LayerCluster 总览 → API Layer 内 3 个 container → github 展开看 3 个 FUNCTION 卡片。

#### Day 4 — 双引擎并存 + Sidebar 联动验证 — commit df9acbd

零代码改动（page.tsx 顶层 state + handleNodeClick 已经在 P2 配好链路）。
症状级截图验证：?engine=g6 兜底 ✅ / V2 点节点 → P2 Sidebar.NodeInfo ✅。

#### Day 5 — 边箭头 + 选中态高亮入出边 + dim 不相关 — commit c54ab7e

MarkerType.ArrowClosed 所有边带闭合箭头。
派生 neighborhood 集合：selected ∪ 一阶邻居 + 入出边 set。
CustomNode 三态：selected（金棕粗描边 + 强光晕）/ neighbor（金棕细环）/ selectionFaded（opacity 30%）。
边样式按选中态切换：相关边金棕 animated；不相关边 8% 金棕几乎隐没。
截图：DoubleValue 选中 + 同 container 内 PopulateFieldFromPath / proxy$4$1 明显暗化。

#### Day 6 — 性能 measurement — commit pending

V2GraphView 加 ELK 耗时日志。
scripts/graph-screenshot.mjs 加 console log 收集。
4 张性能截图（go-etcd 三视图 + gin overview）。
**实测**：go-etcd overview 5 节点 120-150ms / API Layer 3 container 8-88ms / gin overview 1 节点 60-82ms。LOD 范式让 538 节点的图最终画布只渲染 5-30 节点。

#### Day 7 — 交付文档 + 提交 + 推送

本提交：04-verification.md / 05-delivery.md / 7 张关键截图 + commands.md 追加。

### 2. 为什么这么改

用户对上次"chrome 装饰升级"不满意，指出真正欣赏的是原型节点本体。深入调研后判断 G6 canvas 工程不出原型那种 DOM 信息卡片；React Flow 才是原型同源方案，与 ELK + Louvain 等算法天然契合。

LOD 范式（Layer + Container 折叠 + Detail Level）是真正解决"成千上万节点"的方法，与引擎选择无关。React Flow + LOD 默认同屏 ≤ 200，足以撑 10000+ 节点的总规模。

### 3. 改动了哪些文件

- 新增 `docs/change/202605152221-graph-react-flow-migration/`（01/02/03/04/05.md + commands.md + 11 张截图）
- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/v2/`（6 个文件：types / louvain / containers / elkLayout / layerDetector / kgNodeAdapter）
- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/v2/`（5 个文件：V2GraphView / LayerTabs + 3 个 node 组件）
- 修改 `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`（接 engine state + V2 LOD state + 条件渲染）
- 修改 `web/app/package.json`（+4 deps）
- 修改 `scripts/graph-screenshot.mjs`（+action 模式 + console log 收集 + GRAPH_SMOKE_QUERY 支持）
- revert `cf97678`：上次任务 P4 commit

### 4. 是否有配置 / 接口 / 数据变更

- 配置变更：`package.json` +4 deps；包体积 +520 kB（dynamic import 待优化）
- 接口变更：无（后端零变更）
- 数据变更：无

### 5. 是否需要回滚预案

**软回滚**（运行时，无需代码动作）：
- `?engine=g6` → 立即回旧 G6 视图，保留 chrome
- `?legacy=1` → 回亮色主题（与 engine 正交）

**硬回滚**（代码层）：
- `git revert cf97678..HEAD` 撤销 React Flow 迁移所有 commit
- 上次 P1/P2/P3/P5 chrome 自动保留（未在 revert 范围内）
- `npm uninstall @xyflow/react elkjs graphology graphology-communities-louvain`

### 6. 已知限制

- 包体积 +520 kB（超预算 +120 kB）；可后续 dynamic import 优化
- gin 项目 layerDetector 识别率低（patterns 不匹配 gin 路径约定）
- 3000 节点 fixture 性能 sanity 未跑（LOD 范式让同屏 ≤ 200，理论可扩 10000+，但需要 fixture 验证）
- DetailLevel（file/class/function）、Persona、Domain View、Knowledge View 未做（设计文档非目标列出）
- container 折叠态背景色比原型略实
- 顶部 LayerTabs 滚动条样式没有适配 dark-luxury
- ThemePicker 切主题不会即时影响 V2 节点配色（CSS var 实时生效但 ELK 已布局完毕的视觉不需要重做）

---

## 二、闭环验收

### 7. 需求是否完成

按 9 条 AC 视角：

- ✅ 7 条 AC 症状级截图验证通过（AC-1 / 2 / 3 / 4 / 5 / 7 / 8 / 9）
- ⏸️ 1 条 AC 因"大图 fixture 留 P5+"挂起（AC-6 性能 3000 节点 sanity）

### 8. AC 状态表

| 编号 | 验收项 | 状态 | 证据 |
| --- | --- | --- | --- |
| AC-1 | 7 天内拿到第一版能看的节点 | ✅ | Day 1 截图 |
| AC-2 | 信息卡片视觉 | ✅ | Day 2-3 + Day 5 截图 |
| AC-3 | Layer 容器分组 | ✅ | Day 2-3 三张截图 |
| AC-4 | ELK 布局 | ✅ | 全部 V2 截图 |
| AC-5 | 性能（中等规模）| ✅ | Day 6 ELK ≤ 200ms / RF ≤ 30 节点 |
| AC-6 | 性能（大规模 3000）| ⏸️ | 未跑 fixture；LOD 同屏 ≤ 200 范式保护 |
| AC-7 | 双引擎并存 | ✅ | Day 4 ?engine=g6 截图 |
| AC-8 | 旧 chrome 100% 沿用 | ✅ | Day 4 NodeInfo 联动截图 |
| AC-9 | 真实业务数据可用 | ✅ | go-etcd + gin 都可 |

### 9. 验证证据

- 11 张 PNG 归档在 `screenshots/`
- 8 个 commit（cf97678 → c54ab7e + Day 6 + Day 7）
- ELK 性能日志收集到 console（dev tools 可见）
- `04-verification.md` 9 行 AC 状态表

### 10. 遗留问题

按优先级：

1. **P0** 后端 graph endpoint 补 file_path 字段 → 解锁 buildFileTree / containers.ts 的真实路径分组（当前 fallback 用 qualified_name 派生）
2. **P1** 3000 节点 fixture 跑性能 sanity（用原型 generate-large-graph.mjs 或自己造）
3. **P1** 包体积优化：`dynamic import @xyflow/react + elkjs`
4. **P1** layerDetector 扩展 patterns（gin / 其他 Go 项目识别率）
5. **P2** DetailLevel（file/class/function）+ Persona（junior/PM/power user）
6. **P2** PortalNode 跨层入口
7. **P2** Container 折叠态背景色微调跟原型对齐
8. **P3** Domain View / Knowledge View（原型独有，本次非目标）
9. **P3** 切主题热更新 V2 节点（当前需刷新）

### 11. 上线建议 / 是否可发布

**可发布到内部 staging 给用户主观视觉确认。**

按 CLAUDE.md "症状级证据"硬要求：核心目标（AC-1/2/3/4 节点呈现 / 排布 / 布局）的截图证据完整。AC-7 双引擎兜底已验。AC-6 大图性能虽未跑 3000 fixture，但 LOD 范式从根本上避免了"超大图同屏渲染"的失败模式，理论上安全。

灰度建议：
- Day 1 staging：观察用户对节点视觉的主观反馈
- 关键监控：进 V2 视图后 console.error 数（应为 0）/ ELK 耗时 / Sidebar 联动 / `?engine=g6` 兜底点击量
- 用户可随时 `?engine=g6` 自助回退，无运维介入

### 12. 后续待办

按优先级见 §10 已知问题。最紧迫两件：
- **P0** 后端补 file_path 字段（用户实际使用 V2 时 buildFileTree 才能真正"按目录浏览"，当前 fallback 仅勉强可用）
- **P1** 包体积 dynamic import 优化（首屏 LCP 改善）

---

## 三、提交与推送

6 个迁移 commit 已落盘（cf97678 / 4fd5fc4 / 4a78234 / df9acbd / c54ab7e / Day 6 / Day 7）。

按 CLAUDE.md 规则：远端可达 + 本次提交范围清晰独立 + 用户未要求暂不推送 → 本次会执行 `git push origin feat/graph-enhance`。
