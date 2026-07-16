# 02 现状分析：范式呈现层缺口（2026-07-16 双路 Explore 摸底）

> 摸底方式：后端数据模型 + 前端呈现两路并行 Explore，主 agent grep 复核关键结论。全部结论以源码为准。

---

## 一、后端：统一范式已就绪，本任务零后端改动

- **统一范式实体**（`internal/models/paradigm.go` L102-121）：`paradigms` 表，`target_kind` ∈ codeset / document / diagram / table，`origin` ∈ system / user / fusion，`body_markdown` 唯一事实源；`paradigm_versions` 冻结快照。
- **双链**（同文件 L166-189）：`paradigm_asset_links` 多态 join 表，`paradigm_id + asset_kind + asset_id` 联合唯一，`link_origin` ∈ auto / manual / fusion-inherit。
- **端点齐全**（`pkg/api/paradigm/handler.go` L25-43）：
  - `GET /paradigms?target_kind=&origin=` — 按类型列范式 ✅
  - `GET /paradigms/:id/links` — 范式→实例 ✅
  - `GET /paradigms/by-asset?asset_kind=&asset_id=` — 实例→范式（含抽取 job 状态）✅
- codeset = `models.Project`（`pkg/api/paradigm/repository_gorm.go` L206-217 铁证）；文档 = documents；图 = diagram_sets。

## 二、前端：零件都在，缺的是「翻转」本身

### 2.1 paradigms 模块现状

- `src/modules/paradigms/manifest.ts` L7 注释明示「反摆设：范式不贡献顶层导航，只由灵魂条与 My Assets 货架导入」；只注册 `/paradigms` 前缀，draft / fuse 靠 registry 前缀匹配归属（`src/platform/modules/registry.ts` L31-34）。
- **货架页** `src/modules/paradigms/pages/list-page.tsx`：全类型混排 + target_kind / origin 下拉过滤；卡片水合 linkCount + 版本号（`hydrateShelfItem` L33-44）；顶部 CategoryLink 假 Tab（L91-94）单向链去 `/doc-collections`、`/diagram-sets`、`/tack/skills`；圈选 → `/paradigms/fuse?ids=...`（L115-117）。
- **详情页** `pages/detail-page.tsx`：BacklinksPanel（L324-382）调 `api.paradigms.listLinks`，按三类分组、水合资产标题（`hydrateLinkedAsset` L41-70）、`paradigmAssetHref`（`src/components/paradigms/paradigm-ui.ts` L46-55）直达 `/codesets/:id`、`/doc-collections/:id`、`/diagram-sets/:id`。
- draft 页（圈选实例提取范式）、fuse 页（融合画布）动线完整。

### 2.2 入口不对称（本任务要修的核心）

- **实例 → 范式**：有（灵魂条 chip → 抽屉 → 详情；列表圈选 → draft）。
- **范式 → 实例**：有（BacklinksPanel 反链）。
- **但 `/paradigms` 无任何常驻入口**：全仓 grep `href="/paradigms"` / `push('/paradigms')`，模块外指向为**零**；仅详情页面包屑与融合完成页返回按钮。三个实例列表页没有回指范式的对等 tab / 开关。
- paradigms 无 nav 类型支持：`ModuleIconId`（`src/platform/modules/types.ts` L16-24）与 `nav.ts` iconComponents（L74-83）均无 paradigms 项（本任务不上顶导，不动这两处）。

### 2.3 灵魂条挂载缺口

`ParadigmSoulStrip`（`src/components/paradigms/ParadigmSoulStrip.tsx`，调 `api.paradigms.listByAsset`）挂载点仅 3 处：

1. codeset 工作区 `src/app/(dashboard)/codesets/[id]/layout.tsx` L150（full）
2. diagram 详情 `src/modules/diagram-sets/pages/detail-page.tsx` L256（compact）
3. studio 画布 document 节点 `src/components/studio/CanvasPane.tsx` L479

**`/doc-collections/[documentId]` 文档详情页没挂**——三类资产里唯一缺的，本任务补齐。

### 2.4 实例列表页现状

| 页面 | 位置 | 现有范式相关 UI |
| --- | --- | --- |
| `/codesets` | `src/app/(dashboard)/codesets/page.tsx` | 圈选「✦ 提取范式」（L56、L184）→ draft |
| `/doc-collections` | `src/app/(dashboard)/doc-collections/page.tsx` | 同上（L171） |
| `/diagram-sets` | `src/modules/diagram-sets/pages/list-page.tsx` | 圈选提取（L76、L201）+ **旧「图范式」双 Tab**（L40，`DiagramParadigmWorkspace` L181-192） |

### 2.5 三套范式并存（第二批收编对象，本任务不动）

| 系统 | 后端 | 前端 | 状态 |
| --- | --- | --- | --- |
| 统一范式 Paradigm | `pkg/api/paradigm/` | `api.paradigms` + 货架/详情/灵魂条 | 本任务的主体 |
| 图范式 DiagramTemplate（engine-bound） | `pkg/api/diagramparadigm/`；DiagramSet 上 4 个绑定列 + 快照（`internal/models/diagram_set.go` L111-125）；drawchat 注入消费 | diagram-sets 页「图范式」Tab（DiagramParadigmWorkspace）；无「范式→实例」反查端点 | 用户裁决：汲取内容融合进统一体系后彻底丢弃（第二批） |
| 写作范式 DocumentTemplate | `pkg/api/doccreation/` `/doc-creation/paradigms`；`Document.BoundTemplateVersionID` | `doc-collection/ParadigmWorkspace` 全家**孤儿组件**（零挂载） | 同一收编原则适用（第二批） |

### 2.6 API 客户端（本任务全部现成）

`src/lib/api/domains/paradigms.ts`：`list(target_kind/origin)`、`listLinks`（L67）、`listByAsset`（L81-87）、`get`、`listVersions` 等，双向绑定数据前端均可取，且已在 UI 消费（BacklinksPanel / SoulStrip）。

## 三、模块系统落点

- 新页面加在现有 paradigms 模块内最顺：`/paradigms` 前缀已被模块覆盖，`src/app/(dashboard)/paradigms/` 下加静态段薄壳（draft / fuse 先例），页面实体放 `src/modules/paradigms/pages/`；模块开关、gate、i18n 命名空间全现成。
- `/paradigms/[id]` 动态段与新静态段 codeset / document / diagram 并存：Next.js 静态段优先，范式 id 为 UUID，无冲突。
