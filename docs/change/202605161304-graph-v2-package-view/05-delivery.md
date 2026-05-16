# 05 交付总结与闭环 —— V2 加 Package 视图

## 文档信息

- Task ID: 202605161304-graph-v2-package-view
- 日期: 2026-05-16

## 变更说明

### 改了什么

V2 知识图谱顶层分组从"启发式架构层"切换为"Go 原生包结构"为默认。LayerTabs 加 📦 / 🏛️ 二选一切换器，URL `?view=layer` 切回启发式 layer。启发式 layerDetector 完全保留作为可选 view mode 的实现。

### 为什么这么改

用户冒烟反馈：启发式分类（API Layer / Data Layer / ...）对 Go 项目不自然，是把别处的产品形态硬套过来；Go 项目天然就是 module → package → file → function 四层，应该一上来按这个原生层次去看。

### 改动了哪些文件

**新增**：

| 文件 | 用途 |
| --- | --- |
| `_v2/lib/graphGroup.ts` | 统一抽象 `GraphGroup` + `GraphViewMode`，把 `deriveGroups` 派发到两种 mode |
| `_v2/lib/packageDetector.ts` | `groupByPackage` 实现：qname 第一段投票找主域 → mainQnames LCP 找根 → 自适应下钻（单 bucket > 70% 时） → 跳过 Go 版本段 → 顶级包分桶 + 小包合并 Other + 外部归 External |

**改造**：

| 文件 | 变更 |
| --- | --- |
| `_v2/components/LayerTabs.tsx` | Props 由 `LayerDef` 替换为 `GraphGroup[]`；左侧加 📦/🏛️ toggle；count badge 文案随 mode 变 |
| `_v2/components/V2GraphView.tsx` | Props 加 `viewMode`；`groupByLayer` → `deriveGroups`；`onLayersDerived` → `onGroupsDerived`；`buildOverview` 改用 `GraphGroup[]`；`LAYER_DEFS.find` 替换为 `groups.find` |
| `_v2/V2GraphPage.tsx` | 加 `useSearchParams/useRouter/usePathname` → URL 读 `view` 参数；`viewMode` 派生 + `handleViewModeChange`（写 URL + 清 activeLayerId）；`v2Layers` state 改名 `v2Groups: GraphGroup[]`；三处 `groupByLayer` 和 `LAYER_DEFS.find` 全替换 |
| `docs/knowledge-graph-user-guide.md` | 同步：第 2 章添加 "默认 Packages 模式 / 可选 Architecture 模式" 说明 |

**不动**：`_v2/lib/layerDetector.ts`（保留）、`_v2/lib/containers.ts`（复用现有 commonPrefix + firstSegment）、`_legacy/`（物理隔离硬约束）

### 是否有配置变更/接口变更/数据变更

- 无后端 API 变更
- 无 schema 变更
- URL search param 多了一个 `view`（向后兼容，不带 = 默认 package）
- 无 _legacy/ 改动

### 是否需要回滚预案

回滚单 commit 即可。新文件直接 git rm，改造文件 revert。无 schema 影响。

### 已知限制

- 当前 codescalpel 后端不返 file_path，packageDetector 完全依赖 qname。一旦后端恢复 file_path，效果会更精准
- External tab 占节点比可能很大（etcd 占 67%），是数据本身限制（receiver-only qname 节点无 import path）
- 进入某包后 Container 仍按 containers.ts 现有逻辑派生，必要时会 fallback Louvain `Cluster A/B/...`（非子目录名）

## 闭环验收

### 需求是否完成

完成。

### 验收项是否逐条满足

| 验收项 | 状态 |
| --- | --- |
| 默认包视图（裸 URL） | ✅ |
| 切换器 📦 / 🏛️ | ✅ |
| 启发式 layer 模式完整保留 | ✅ |
| URL ?view=layer 持久化 | ✅ |
| 切换 mode 自动清 activeLayerId | ✅ |
| 顶层 tab 按真实 Go 项目结构 | ✅（etcd: tools / contrib / server / client / api） |
| 小包合并 Other / 外部归 External | ✅ |
| LCP outlier 自动下钻 | ✅ |
| 跳过 Go 版本段 | ✅ |
| build pass + chromium 症状级验证 | ✅ |
| 用户文档同步 | ✅ |

### 验证证据

- `next build ✓ Compiled successfully`
- chromium 4 次迭代调优后最终输出：
  - 默认 tabs: `tools 113 / contrib 28 / server 14 / client 6 / api 6 / Other 10 / External 361` = 538 ✓
  - Architecture 模式 tabs 完整保留：`API Layer 29 / Data Layer 25 / Infrastructure Layer 17 / Utility Layer 2 / Entrypoints 35`
  - URL 切换 ✓
- 截图：`/tmp/pkgview-1-default.png` / `pkgview-2-layer.png` / `pkgview-3-pkg-detail.png`

### 遗留问题

无强制后续。如未来想要"完全按目录强制 Container 折叠"（避免 Louvain fallback），可以单开任务改 `containers.ts:deriveContainers` 增加 `forceStrategy='folder'` 路径。

### 上线建议 / 是否可发布

可发布。改动局限在 V2 视图层（GraphGroup 抽象 + 新 packageDetector + LayerTabs toggle），物理隔离硬约束自始至终满足，回滚成本低。
