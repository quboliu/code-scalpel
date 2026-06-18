# 交付总结：UA 风格 Cards graph 首版

本次在 `feat/graph-cards-view` 分支恢复并重做了 `/codesets/[id]/graph?view=cards`。

## 交付内容

- 新增 Cards 视图入口，默认 `/graph` MapLibre 地图不变。
- `/graph` 页面新增可见的 `地图 / Cards` 切换入口：
  - 默认地图视图左上角显示入口。
  - Cards 视图 header 中显示同一入口。
  - Cards 首次 onboarding 弹层不会遮挡或阻断切回地图。
- 新增 GeoJSON 到 UA Cards model 的适配层：
  - 项目概览层为 layer card。
  - layer 层为 package card。
  - package 层为 file/symbol card 与外部 package portal。
  - 关系边复用同一套 relEdge 数据，按层级做聚合或真实连接。
- 新增 UA 风格 React Flow 工作台：
  - 全屏深色 UI。
  - header + SearchBar 双行结构。
  - Overview / Learn / Deep Dive、Structural / Domain、Diff、Detail、类型筛选、Filter / Export / Path / Theme / Help。
  - Controls、MiniMap、点状背景。
  - 右侧 ProjectOverview / Project Tour / 实体信息面板。
  - onboarding overlay。
- 搜索升级：
  - 覆盖 layer/package/file/rendered symbol。
  - 全量搜索未渲染 symbol；命中后定位到所属 file。
  - 点击结果切换到目标层级并居中选中节点。
- 国际化升级：
  - Cards 默认中文，不再跟随浏览器语言自动切英文。
  - header 新增中英文切换按钮。
  - 用户选择写入 `code-scalpel-cards-locale`，刷新后保持。
  - 补齐 header、搜索、ProjectOverview、节点卡片和信息面板的主要中文文案。
- Package 详情层 container 交互：
  - 默认只显示 file card 与外部 package portal，不一次性铺开所有 symbol。
  - 点击 file card 展开/收起该文件内已渲染 symbol。
  - 搜索或右侧选择已渲染 symbol 时，自动展开所属 file 并选中 symbol。
  - relation 边复用同一套事实关系，在折叠态投影/聚合到 file-to-file 或 file-to-portal，展开态恢复到当前可见 symbol/file 端点。
  - 一跳高亮基于当前可见边重新计算，不再引入第二套 focus 线。
- Code Viewer：
  - file / symbol 信息面板新增 `打开代码`。
  - 底部 dock 展示源码，可扩大为 modal。
  - symbol 打开源码时高亮并自动滚动到符号起止行。
  - 源码路径从 `/tmp/job-.../source/...` 归一化为源码树相对路径。
  - 复用现有 `api.files.content(projectId, path)`，未新增后端 API。
- Path Finder：
  - header 的 `Path/路径` 按钮打开 UA 风格路径查找 modal。
  - 起点/终点来自当前画布可见节点。
  - 以当前投影/聚合后的可见边做无向 BFS，计算当前视图最短路径。
  - 路径结果展示节点列表，点击任一节点会定位并关闭 modal。
  - 路径高亮复用当前 React Flow 的已有节点和已有边，不新增第二套 path/focus edge。
  - 候选节点路径显示使用源码树相对路径，不暴露 `/tmp/job-.../source/...` 临时绝对路径。
- Filter Panel：
  - header 的 `Filter/筛选` 按钮打开 UA 风格 dropdown panel。
  - 面板包含节点类型、复杂度、层级、边类别。
  - 节点类型快捷按钮和 Filter Panel 共享同一份 `nodeKinds` 状态。
  - layer filter 默认不启用；勾选后收窄到指定 layer。
  - edge type filter 作用在同一套当前可见边上，并影响一跳高亮和 Path Finder 候选边。
  - complexity 使用 Cards 前端适配层派生，不写回后端。
- 新增 `ua-cards-model` 单测。
- 新增代码级对照文档：`06-code-level-comparison.md`。

## 验证结论

- `npm run test -- ua-cards-model`：通过。
- `npm run build`：通过。
- 3002 真实部署：通过。
- Chromium 症状级验证：overview、onboarding、搜索 `ContextAssembler`、搜索结果导航、选中节点居中、console error 均通过。
- Chromium 症状级验证：默认中文、切换英文、刷新持久化、header 不换行均通过。
- Chromium 症状级验证：`pkg/rag` 默认折叠、`pipeline.go` 展开/收起、搜索 `Retrieve` 自动展开并选中、console error 均通过。
- Chromium 症状级验证：`Retrieve` 的 Code Viewer dock、modal、源码行渲染、行高亮、自动滚动、Esc 关闭链路、临时路径隐藏、console error 均通过。
- Chromium 症状级验证：Path Finder 的 modal、`pipeline.go -> Retrieve` 路径、2 个路径节点、1 条路径边、点击路径节点关闭 modal、临时路径隐藏、4xx response=0、console error=0 均通过。
- Chromium 症状级验证：Filter Panel 的四组筛选、layer filter 收窄 overview、Path Finder 候选跟随可见节点、edge type filter 影响可见边、4xx response=0、console error=0 均通过。
- 合并到 `main` 后，`npm run test -- ua-cards-model geojson-api` 通过。
- 合并到 `main` 后，`NEXT_TELEMETRY_DISABLED=1 npm run build` 通过。
- 正式 Docker frontend 镜像 `code-scalpel:latest` 构建通过。
- `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph` 已由主 compose 的 `codescalpel-frontend` 容器部署。
- Chromium 症状级验证：3000 默认地图入口、点击 Cards、Cards onboarding 存在时切回地图、URL 状态、MapLibre canvas / React Flow 挂载状态、console error=0 均通过。
- 临时 3002 standalone 预览服务已停止，3002 端口未监听。

## 闭环结论

本次完成了 Cards 视图向 Understand Anything UI/交互形态的第一轮代码级对齐，并补上 package detail 的 file container 折叠/展开、统一边投影、Code Viewer、Path Finder、Filter Panel 和 `/graph` 可见视图切换入口。分支内容已合并到 `main`，正式版本已部署到 3000，3002 临时预览已清理。后续 Cards 功能开发与测试以 `main` 为基线继续推进 ExportMenu、ThemePicker、KeyboardShortcutsHelp、Diff overlay、完整 LearnPanel 等 UA 深层能力。
