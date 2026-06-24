# 知识图谱使用说明

> 适用于 Code Scalpel 控制台 → Codesets → 任一 codeset → Graph。
> 当前 Graph 正式入口只有同一路由下的两个 Graph View Variant：MapLibre 地图（默认）与 UA Cards（`view=cards`）。旧 `engine=rf/g6` 逃生口已退役。

---

## 1. 入口

进入路径：左侧主导航 **Codesets** → 选一个 codeset → 顶部 tab 进入 **Graph**。

常用 URL：

| 视图 | URL | 说明 |
| --- | --- | --- |
| MapLibre 地图 | `/codesets/<codeset-id>/graph` | 默认视图 |
| MapLibre 地图 | `/codesets/<codeset-id>/graph?view=map` | 显式地图视图 |
| UA Cards | `/codesets/<codeset-id>/graph?view=cards` | 卡片大地图视图 |

`?engine=rf` 和 `?engine=g6` 不再是有效切换参数；旧 query 会被忽略并回到默认地图视图。

---

## 2. MapLibre 地图视图

MapLibre 是默认 Graph View Variant。它消费后端预计算的图谱地图 GeoJSON，将同一份世界坐标、文件地块、道路和标签交给地图引擎渲染。

你应该把它理解成一张代码地图：

- Package / Scope 是区块。
- File 是地图上的地块或建筑。
- Symbol 是高 zoom 后显现的细粒度实体。
- Relationship Path 以道路或高亮道路表达。

常见操作：

| 操作 | 结果 |
| --- | --- |
| 滚轮 / 触控板缩放 | 切换 LOD，放大后显示更多文件与符号细节 |
| 拖拽平移 | 在同一张世界坐标地图中移动视野 |
| 点击 package / file / symbol | 右侧信息面板显示当前实体与关系摘要 |
| 选择关系 | 地图上高亮对应道路，避免另起一套临时连线 |
| 切到 Cards | 使用右上视图切换，URL 变为 `?view=cards` |

如果地图显示"布局未就绪"或空态，通常表示该 codeset 还没有完成 graph map layout / tile 产物。先检查分析任务状态，必要时重新触发分析或布局重建。

---

## 3. UA Cards 视图

UA Cards 是同一个 graph 的另一种表现形态，不是第二套图谱。

它读取与 MapLibre 地图一致的图谱事实源，再应用自己的 View Projection：用卡片、面板、搜索、路径查找和阅读轨迹来增强可读性。它可以调整卡片排版和视觉投影，但不能改变实体身份、Package Island、Relationship Neighborhood 或 Relationship Path 事实。

常见操作：

| 操作 | 结果 |
| --- | --- |
| 搜索文件 / symbol | 聚焦对应卡片或节点 |
| 点击卡片 | 右侧信息面板显示详情、关系和代码入口 |
| 使用 Path Finder | 在当前可见结构中找路径并高亮 |
| 切换语言 / 主题 | 改变展示文案与视觉皮肤，不改变 graph facts |
| 切回地图 | URL 回到 `/codesets/<id>/graph` |

Cards 首屏优先帮助阅读结构，不承诺展示所有底层 symbol。细粒度内容会随 zoom、筛选或选择状态逐步显现。

---

## 4. Graph 子页面

Graph 模块还有几个并列子页面，它们不是视图变体：

| 页面 | URL | 用途 |
| --- | --- | --- |
| 图实体目录 | `/codesets/<id>/graph/catalog` | 浏览节点/边目录、筛选实体 |
| 图谱地图直达 | `/codesets/<id>/graph/map` | 直达 MapLibre 地图子路由 |
| Explorer | `/codesets/<id>/explorer` | 项目浏览器 |
| Query | `/codesets/<id>/query` | Cypher / Text2Cypher 查询 |
| Insights | `/codesets/<id>/insights` | 项目级洞察 |

Graph 视图变体只通过 `/codesets/<id>/graph?view=...` 表达，不再通过 `engine` 表达。

---

## 5. 常见问题

| 现象 | 处理 |
| --- | --- |
| 地图空白或提示未就绪 | 检查分析和 layout 任务是否完成 |
| Cards 一直 loading | 检查 graph map GeoJSON 或 UA native source 是否可用 |
| 旧链接带 `?engine=g6` / `?engine=rf` | 这是退役参数，删除 query 后访问默认地图 |
| 看不懂关系高亮 | 优先看右侧信息面板，Relationship Path 应与地图道路重合 |
| 需要看原始实体列表 | 进入 `/codesets/<id>/graph/catalog` |

---

## 6. 维护说明

- 正式 graph interface：`view=map|cards`。
- `engine=rf/g6` 已在 2026-06-24 R2 删除，不应重新写入用户文档或导航。
- React Flow 仍用于 UA Cards 的实现细节；G6 仍用于小型 `KGGraphRenderer` 场景。这些是 implementation，不是 Graph 的用户入口。
