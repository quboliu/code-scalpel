# 知识图谱使用说明（V2）

> 适用于 Code Scalpel 控制台 → Codesets → 任一 codeset → Graph 模块下的 Visualization 子页面。
> 文档基于 2026-05-16 版 V2（React Flow 引擎）。Legacy（G6）引擎保留，但本文不展开，最后一节简单说明如何切换。

---

## 1. 我在哪儿？整体导航地图

进入路径：左侧主导航 **Codesets** → 选一个 codeset（如 `go-etcd-v3.5.16`）→ 上方 **Graph** tab → 下方 **Visualization** 子 tab。

页面 URL 形如：`/codesets/<codeset-id>/graph`

页面从外到内有四层 nav，初次进来容易混：

| 层级 | 在哪里 | 作用 |
| --- | --- | --- |
| 一级 | 顶部黑色横条 | 大模块导航：Codesets / Documents / Diagram Sets / ... |
| 二级 | 项目名下方 | 当前 codeset 的页面：Overview / Upload / **Graph** / Files / Q&A / ... |
| 三级 | "Graph" 下方 | Graph 模块的子页面：**Visualization** / Explorer / Catalog / Text2Cypher / Insights |
| 四级 | Visualization 正文内顶栏 | 本文档要讲的全部按钮 |

> ⚠️ **两个 "Insights" 不一样**：
> - 三级 nav 的 "Insights" 是另一个独立页面（与本图谱无关）
> - 四级顶栏右上角的 📊 按钮（本文重点）才是本图谱里的 "Graph Insights 抽屉"

---

## 2. 主视图的两种状态：Overview 与 Group Detail

V2 用"两段式 LOD（细节层级）"组织节点，避免一次把成千上万节点全画出来。

### 2.1 两种顶层分组方式（View Mode）

LayerTabs 最左侧有一个二选一切换器：

- **📦 Packages（默认）**：按 Go 项目原生结构。顶层 tab 是项目内的一级包名（如 etcd 的 `tools / contrib / server / client / api`），第三方依赖/stdlib 合并为 `External`。
- **🏛️ Architecture**：按启发式架构层（API Layer / Data Layer / Infrastructure Layer / Utility Layer / Entrypoints / Service Layer / UI Layer / Middleware Layer）。基于路径/包名/节点名关键字推断，仅对显示了节点的层名进行展示。

切换会写到 URL 的 `?view=` 参数（默认 package 不写入）。切换的同时会回到 Overview（清空当前选中的 group），避免两种 mode 的 id 冲突。

> Package 算法说明：识别"主域"（节点最多的 qname 第一段，通常是项目 module 域）→ 取主域内所有 qname 的最长公共前缀作为项目根 → 剥根后跳过 Go 版本段（`v3 / v3.5`）→ 取第一段作为顶层 tab。若 LCP 被少数 outlier 拉短导致单 tab 持有 > 70% 节点，会自动下钻一层。节点数 < 5 的小包合并为 `Other`。

### 2.2 Overview（鸟瞰，默认状态）

刚进图谱时看到的是 Overview：画布上是若干个 **大方块**，每块代表一个 **顶层分组**（package 或 layer，取决于当前 view mode）。

- 大方块上写着：分组名 + 节点数（package mode 还会显示包描述如有）
- **点击大方块** 即可进入该分组的细节视图

### 2.3 Group Detail（分组细节）

进入某个分组后，画布显示：

- 该组内的 **Container 节点**（折叠态，看起来是中等矩形，写着子包名 + 节点数）
- Container 之间的连线（包之间的调用 / 依赖关系）

**点击 Container** 可以折叠/展开。展开后：

- Container 内部显示具体的 **业务节点**（Function / Method / Struct / Interface / ...，每个是带类型标记的圆角卡片）

### 2.4 如何切换分组

正文顶部一排 **LayerTabs**：

- 左侧 **📦 Packages / 🏛️ Architecture** 切换 view mode
- 中间 **Overview** 回到鸟瞰
- 右侧各分组 tab（包名 / 架构层名）
- 当前进入某个分组后，工具栏会出现 **Expand all** / **Collapse all** 一键操作

> Container 自动按 file_path / qname / Louvain 社区聚类生成。当 Container 子路径前缀不够长或单一桶占比过高时会自动 fallback 到 Louvain，显示为 `Cluster A / B / C ...`。

---

## 3. 顶栏（四级）按钮逐个讲

从左到右：

| 元素 | 图标/文字 | 作用 |
| --- | --- | --- |
| 项目名 | "Knowledge Graph Explorer / go-etcd-v3.5.16" | 当前 codeset 名 |
| 搜索框 | "Search by node name..." | **按节点名快速搜索**。键入 2 个字符以上会弹下拉，选中一个节点会自动切到它所在 layer + 展开它所在 Container + 高亮它 |
| 计数 | "538 Total nodes / 853 Total edges" | 当前图谱规模 |
| ✨ Explain | Sparkles 图标 + 字 | 打开 **AI 解释抽屉**：基于当前可见节点/边给整体 / 子图的自然语言解释 |
| 🗺️ | Route 图标（路径） | 打开 **Path Finder 抽屉**：选 From + To 两个节点，找到调用路径 |
| 📊 | BarChart3 图标 | 打开 **Graph Insights 抽屉**：项目级 stats + 热点排行 + 循环依赖 |
| ⭐ | Star 图标，可能带数字徽标 | 打开 **Bookmarks 抽屉**：所有收藏的节点；徽标数字是已收藏总数 |
| ⌨️ | Keyboard 图标 | 打开 **键盘快捷键帮助** |
| 🌗 | Sun/Moon 图标 | **主题切换**：Light / Dark Luxury |
| ⛶ | Maximize2 图标 | **沉浸模式**（全屏隐藏上层 nav）；Esc 退出 |

---

## 4. 抽屉（右侧浮层）功能详解

打开某个抽屉时，右侧会替换默认的 Sidebar（Info / Files）。同一时刻最多只有一个抽屉是开的；它们的优先级（哪个会盖住哪个）是：AI Explain > Bookmark > Analysis > PathFinder > Insights。

### 4.1 AI Explain（✨ Explain）

让 AI 用自然语言解释当前看到的图谱：选了节点就解释那个节点的角色；没选就解释整张可见子图。

- 适合场景："这个模块到底是干什么的，我看不懂"
- 关闭：抽屉右上 X 或 Esc

### 4.2 Bookmarks（⭐）

收藏夹。点列表项可以**跳转**到对应节点（自动切 layer + 展开 Container + 高亮）。

- 添加书签的两种方式：
  - 节点详情面板（NodeInfo）顶部的 ⭐
  - 右键节点 → "Bookmark"
- 删除：列表项 hover 时显示的垃圾桶图标
- 关闭：X 或 Esc

### 4.3 Analysis（从节点详情或右键菜单触发）

跑一次代码级分析后展示结果。支持 6 种分析：

| 类型 | 适用节点 | 含义 |
| --- | --- | --- |
| Find callers | Function / Method | 谁调用了我 |
| Find callees | Function / Method | 我调用了谁 |
| Find implementations | Interface | 谁实现了我 |
| Interfaces of | Class / Struct / TypeAlias | 我实现了哪些接口 |
| Field access | Field / Variable | 谁读/写了我 |
| Impact | 任意 | 改我会影响哪些节点 |

- 触发方式：选中节点 → 右侧 NodeInfo "DEEP ANALYSIS" 区域按钮；或直接右键节点 → 对应菜单项
- 结果列表里每一项可点击跳转

### 4.4 Path Finder（🗺️）

查任意两个节点之间的调用路径。

操作步骤：
1. 点顶栏 🗺️ 按钮打开抽屉
2. **From** 选一个节点（在 NodePicker 里键入名字，下拉里选）
3. **To** 选另一个节点
4. 设 Max depth（默认 6）
5. 点 **Find** —— 结果是带编号的节点链
6. 点链上的任意一项可跳转过去查看

### 4.5 Graph Insights（📊）

项目级体检视图，**不需要选中任何节点**就能用。内容：

- **Summary**：包数 / 函数数 / 方法数 / 调用数 / 引用数 / 读 / 写
- **Hot Libraries / Hot Packages / Hot Files / Hot Functions / Entry Functions**：5 个热点排行，可折叠
- **Cross-package Calls**：跨包调用对（哪两个包之间联系最紧）
- **Cyclic Packages**：循环依赖（amber 警告色高亮，意味着潜在架构坏味道）

每条热点 item 可点击跳转到对应节点。

---

## 5. 节点交互速查

| 操作 | 效果 |
| --- | --- |
| **左键**点 LayerCluster（鸟瞰大方块） | 进入该层 detail |
| **左键**点 Container（折叠态矩形） | 展开/折叠该 Container |
| **左键**点业务节点（Function/Method 等卡片） | 选中并在右侧 Sidebar 显示 NodeInfo |
| **左键**点节点之间的连线 | 选中边，右侧 Sidebar 显示 EdgeInfo |
| **右键**点业务节点 | 弹出节点右键菜单（详见 5.1） |
| **左键**点画布空白处 | 取消选中 |
| 滚轮 | 缩放 |
| 鼠标按住拖动 | 平移画布 |

### 5.1 节点右键菜单

右键任意业务节点（function / method / struct / interface 等），弹出菜单，菜单顶部显示节点类型 + 名字，下方按你的节点类型动态显示菜单项：

- **Focus** — 聚焦该节点（等同于搜索后跳转）
- **View source**（仅当节点有源文件路径时显示）— 打开右侧源码查看抽屉
- **Bookmark / Remove bookmark** — 切换收藏
- **AI Explain** — 打开 AI 解释抽屉解释这个节点
- **Find callers / callees / Impact**（函数/方法节点）
- **Find implementations / Impact**（Interface 节点）
- **Interfaces / Impact**（Class/Struct 节点）
- **Field access / Impact**（Field/Variable 节点）
- **Impact**（其他类型）

菜单关闭方式：点菜单外任意处 / Esc / 点中任意一项后自动关闭。

---

## 6. 右侧 Sidebar：Info 与 Files

右侧默认显示 **Sidebar**，顶部有两个 tab：

### 6.1 Info Tab（默认）

按当前选中状态显示不同内容：

#### 6.1.1 空闲态（未选节点） → **ProjectOverview**

- 项目名 + 一句话提示
- 4 个 stat card：Nodes / Edges / Packages / Avg Degree（含密度）
- Node Types 类型分布（top 8，带颜色 dot 和百分比）

#### 6.1.2 选中节点 → **NodeInfo**

- 顶部：节点类型 badge + 收藏星 ⭐ + 关闭 X
- 节点名（大字）+ 完整 qualified_name
- 三个折叠区：
  - **META** — 包名 / Calls / Called By / 其它元信息
  - **MORE** — 更详细的属性
  - **DEEP ANALYSIS** — 直接触发 6 种 Analysis 的按钮
- 底部：
  - **Focus** — 聚焦该节点（重新居中 + 高亮）
  - **Expand** — 展开节点的邻居（适合做局部探索）
  - **View source** — 若节点有 file_path，打开右侧的源码抽屉

#### 6.1.3 选中边 → **EdgeInfo**

- 边类型（如 Calls / Implements / Reads / Writes）+ 调用次数等
- 链接：点 source / target 跳转到那一端的节点

### 6.2 Files Tab

源代码文件树。

- 按目录层级展开
- 点击文件 → 打开右侧源码查看抽屉，文件以代码高亮显示
- 抽屉顶部有"展开/收起"切换全屏

---

## 7. 主题与全屏

- **🌗 主题切换**：Light（默认，浅色）/ Dark Luxury（暗色金棕色调）。选择记忆在 localStorage。
- **⛶ 沉浸模式**：隐藏顶部一二级 nav，给画布最大空间。再按 Esc 或再点按钮退出。

---

## 8. 键盘快捷键

按 **Shift + ?** 随时打开快捷键面板。完整清单：

| 快捷键 | 作用 |
| --- | --- |
| Shift + ? | 显示 / 关闭快捷键帮助 |
| Esc | **分层关闭**（按以下优先级一次关一项）：右键菜单 → 帮助 → 全屏源码 → 源码抽屉 → Analysis → PathFinder → Insights → Bookmark → AI Explain → 节点/边选中 → 当前 Layer（回到 Overview）→ 沉浸模式 |
| / | 聚焦顶栏搜索框 |
| i | 切换沉浸模式（全屏） |
| e | 切换 AI Explain 抽屉 |
| b | 切换 Bookmark 抽屉 |
| p | 切换 PathFinder 抽屉 |
| 1 | 侧栏 → Info Tab |
| 2 | 侧栏 → Files Tab |

> 注：上面 e/b/p/i 字母在没聚焦在输入框时才生效。Insights 抽屉暂无独立字母键，可通过顶栏 📊 按钮打开。

---

## 9. 几个常见任务怎么走（cookbook）

### 9.1 我想找一个特定函数

1. 顶栏搜索框输入名字（如 `operateHeaders`）
2. 下拉选中 → 自动切到那个函数所在 layer + 展开 Container + 高亮

### 9.2 我想看一个函数被谁调用 / 调用了谁

1. 找到该函数（搜索或导航过来）
2. **右键** → Find callers / Find callees
3. 右侧 Analysis 抽屉显示结果列表，点任意一项跳到目标节点

### 9.3 我想查两个函数之间的调用路径

1. 顶栏点 🗺️
2. From 选起点函数，To 选终点函数
3. 点 Find，看到路径

### 9.4 我想了解整个项目的"健康度"

1. 顶栏点 📊（Graph Insights）
2. 看 **Summary** 的总量级
3. 看 **Hot Functions / Hot Packages**：高分项往往是核心或瓶颈
4. 看 **Cyclic Packages**：若有项，意味着存在包级循环依赖（架构信号）

### 9.5 我想收藏几个关键节点反复回看

1. 选中或右键节点 → 点 ⭐ 收藏
2. 之后顶栏 ⭐（带数字徽标）打开 Bookmarks 抽屉，点一下就跳过去

### 9.6 我想看某个节点对应的源代码

1. 选中该节点（要求该节点有 file_path，stub 函数等可能没有）
2. NodeInfo 底部 → **View source**
3. 也可以右键 → View source
4. 源码抽屉支持代码高亮 + 全屏切换

### 9.7 我看不懂当前的图

1. 顶栏 ✨ Explain
2. AI 会基于当前可见节点/边生成自然语言解释

---

## 10. 关于 Legacy（G6）引擎

V2（React Flow）是默认引擎。还保留了基于 G6 的 Legacy 引擎作为对照，**两套前端代码物理隔离**：

- URL 加 `?engine=g6` 即可切换到 Legacy，例如：
  `/codesets/<id>/graph?engine=g6`
- Legacy 不会被新功能改动影响（永久静态保留）
- 推荐使用 V2 —— 后续所有功能（Search 跳转 / Bookmark / Analysis / PathFinder / 右键菜单 / Insights）都只在 V2 里实现

---

## 11. 出现"看不到节点"或"按钮没反应"时怎么办

- **画布是空的**：检查顶栏 Total nodes 数字是否为 0；如果是 0，说明该 codeset 的图谱还没构建好或解析失败，去 Upload 页重新提交或查看 worker 日志
- **进入 Layer 后还是没有节点**：可能该层下的 Container 全是折叠态。点顶部 "Expand all" 一次性展开
- **某个 hotspot 点了 jump 没动静**：浏览器 console 可能会有 `[insights] node not found for ...` 警告，说明该 hotspot 是项目级统计里的节点（如来自三方库或未在图谱中显示的节点），属预期
- **键盘字母键不响应**：先点一下画布空白处（避免焦点在搜索框等输入控件里）

如果遇到本说明里没覆盖的奇怪行为，欢迎记录现象 + 重现步骤反馈，方便定位是 bug 还是设计意图。
