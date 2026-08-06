# 需求分析：基于 Understand Anything 重做 Cards 视图

## 背景

旧 Cards 视图已经在 `feat/graph-cards-view` 分支移除。用户要求新实现不要继续沿用旧 MapLibre Cards，而是全面接入 Understand Anything 项目的 UI 与交互形态；底层数据源替换为本项目自己的知识图谱数据。

Understand Anything 源码位于 `/tmp/understand-anything-src`，许可证为 MIT。

## 目标

- 恢复 `/codesets/[id]/graph?view=cards` 入口，但使用新的 React Flow / XYFlow 视图。
- UI 和交互以 Understand Anything dashboard 为目标：
  - 全屏深色工作台。
  - 顶部 header、搜索、筛选/图例、右侧信息栏。
  - React Flow 画布、点状背景、Controls、MiniMap。
  - 固定卡片节点、柔和曲线边、点击节点选中并高亮一跳关系。
- 底层数据接入本项目 `/graph/map/geojson`：
  - package → layer/package cluster card。
  - file → file card。
  - symbol → function/class/method 等 symbol card。
  - relEdge → symbol 关系边。
- 做好首版国际化结构，界面文案集中在 Cards 本地 locale 中，不散落硬编码。
- Cards 视图默认显示中文，并提供中英文切换按钮；用户切换结果需要持久化。
- Package 详情层需要升级为 UA 风格的 container 交互：
  - 默认不把一个 package 内的所有 symbol 一次性铺开，先以 file card 作为容器展示。
  - 点击或搜索到文件/符号时，展开对应文件容器，露出该文件内已进入渲染预算的 symbol card。
  - 边线必须复用同一套关系网络；符号隐藏时关系边投影到 file card，符号展开后关系边连接到可见 symbol card。
  - 选中任一 file/symbol 后，高亮的仍是当前可见图中的一跳关系，不额外绘制第二套 focus 线。
- Cards 视图需要补齐 UA 的 Code Viewer 基础能力：
  - 在 file / symbol 信息面板提供打开源码入口。
  - 打开后以底部 slide-up 面板展示文件内容。
  - 支持扩大为居中 modal，并可关闭。
  - symbol 打开源码时应高亮其起止行；file 打开源码时展示完整文件。
  - 数据复用现有 `/projects/:id/files/content` API，不新增后端接口。
- Cards 视图需要补齐 UA 的 Path Finder 基础能力：
  - Header 的 `Path` 按钮应打开路径查找弹层，而不是占位式适应视图。
  - 起点和终点必须来自当前画布可见节点。
  - 路径查找使用当前可见图上的同一批边，按无向 BFS 计算最短路径。
  - 找到路径后，节点列表可点击定位到对应节点。
  - 找到路径后，画布上必须复用当前可见节点和边做高亮，不额外绘制第二套 focus/path 线。
- Cards 视图需要补齐 UA 的 Filter Panel 基础能力：
  - Header 的 `Filter` 按钮应打开 UA 风格 dropdown panel，而不是重置筛选。
  - Panel 至少包含节点类型、复杂度、层级、边类别四组筛选，对齐 UA `FilterPanel.tsx` 的结构。
  - 节点类型筛选需要继续覆盖 package/file/symbol 的可见性。
  - 层级筛选默认不启用；一旦选择 layer，只展示这些 layer 相关节点。
  - 边类别筛选需要作用在同一套关系边上，并影响一跳高亮和 Path Finder 的候选边。
  - 复杂度字段在本项目 GeoJSON 中没有原始事实字段，本轮允许由 Cards 适配层基于文件 LOC、符号度数、package/file/symbol 数量派生，但必须在设计文档中说明。

## 非目标

- 本次不复制旧 MapLibre Cards 实现。
- 本次不做 LLM 实时解释的新后端能力；先复用已有 `GraphInfoPanel` 的懒加载说明能力。
- 本次不做完整 diff overlay。
- 本次只搬迁 Path Finder 的基础路径查找能力，不做后端持久化路径解释。
- 本次提供 UA 风格 Project Tour 入口与 layer 导览，但不接入后端生成的完整 tour 文案。
- 本次不新增后端 API。

## 用户故事

作为用户，我可以在同一 graph 页面切到 `view=cards`，看到类似 Understand Anything 的卡片知识图谱；点击任意 package/file/symbol 后，相关一跳节点和边被高亮，右侧信息栏展示该实体的基本信息和已有解释能力。

## 输入输出

- 输入：项目 ID、现有 GeoJSON 图谱数据、浏览器本地语言。
- 输出：可运行的 UA 风格 Cards graph view。

## 影响范围

- 前端 graph dispatcher。
- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/`。
- 可能新增 focused 单元测试覆盖 GeoJSON → Cards model 转换。

## 约束

- 保持默认 `/graph` MapLibre 地图不变。
- `?engine=rf` / `?engine=g6` 隐藏逃生口不变。
- React Flow 节点必须非拖拽、不可连线，作为阅读型大地图。
- 大图性能优先：首版需要限制超大 symbol 节点数量，不能一次渲染无限节点导致浏览器卡死。
- 参考 Understand Anything 的交互形态，但源码实现落在本项目自己的 Cards 适配层中。

## 验收

- `/graph?view=cards` 能打开新视图。
- `/graph` 默认地图视图中必须有可见的 `地图 / Cards` 切换入口，不需要用户手写 query 参数。
- Cards 视图顶部也必须保留同一切换入口；即使首次 onboarding 弹层显示，也不能遮挡或阻断切回地图。
- 页面不是旧 MapLibre Cards；应使用 React Flow。
- 鼠标滚轮、触控板缩放、拖拽平移可用。
- 节点和边来自本项目 GeoJSON。
- 点击节点后高亮一跳关系，右侧信息区域切换到对应实体。
- `npm run test` 中相关测试通过，`npm run build` 通过。
- 清空语言设置后首次进入 Cards 视图应默认中文。
- 点击语言按钮可切换英文，再次刷新后保持英文。
- 进入 package 详情层时默认可见节点应以 file card / 外部 package portal 为主，避免文件内 symbol 全量平铺造成混乱。
- 点击 file card 后，该文件内已渲染 symbol 展开；再次点击可收起。
- 搜索或从右侧信息栏选择 symbol 时，应自动进入所属 package 并展开所属 file。
- 同一批 symbol 关系在折叠态应聚合为 file-to-file / file-to-portal 边，展开态应自动恢复到可见 symbol-to-symbol / symbol-to-file 边。
- file / symbol 信息面板点击“打开代码”后，应出现 UA 风格源码查看器；源码请求失败、二进制文件、截断文件都要有明确状态提示。
- 点击 `Path` 后，应出现 UA 风格路径查找弹层。
- Path Finder 中选择当前画布可见的两个节点后，应能计算最短路径；有路径时展示路径节点列表，无路径时显示明确空状态。
- Path Finder 的路径高亮必须落在当前画布已有节点和已有边上，不新增额外路径边。
- 点击 `Filter` 后，应出现 UA 风格筛选面板。
- 面板中切换节点类型、复杂度、层级、边类别后，React Flow 画布的节点、边、一跳高亮和 Path Finder 候选集合都应跟随同一套可见图更新。
- Cards 分支合并到 `main` 后，正式前端部署在 `http://192.168.67.3:3000`；临时 3002 预览服务应清理。
