# 验证记录：UA 风格 Cards graph 首版

## 自动化测试

- `npm run test -- ua-cards-model`
  - 结果：通过。
  - 覆盖：GeoJSON 到 Cards model 的三层结构、layer/package/detail slice、file/symbol selection、relation neighbor。
- 本轮语言切换改动后再次执行 `npm run test -- ua-cards-model`，结果通过。
- 本轮 package container 折叠/展开改动后再次执行 `npm run test -- ua-cards-model`，结果通过。
- 本轮 Code Viewer 改动后再次执行 `npm run test -- ua-cards-model`，结果通过。
- 本轮 Path Finder 改动后执行 `npm run test -- ua-cards-model`，结果通过。
- Path Finder 路径展示去临时前缀后再次执行 `npm run test -- ua-cards-model`，结果通过。
- 本轮 Filter Panel 改动后执行 `npm run test -- ua-cards-model`，结果通过。

## 构建验证

- `npm run build`
  - 结果：通过。
  - 说明：构建过程中仍有仓库既有 lint warning，均不来自本次 Cards 文件；Next build 最终退出码为 0。
- 本轮语言切换改动后再次执行 `NEXT_TELEMETRY_DISABLED=1 npm run build`，结果通过。
- 本轮 package container 折叠/展开改动后再次执行 `NEXT_TELEMETRY_DISABLED=1 npm run build`，结果通过。
- 本轮 Code Viewer 改动后再次执行 `NEXT_TELEMETRY_DISABLED=1 npm run build`，结果通过。
- 本轮 Path Finder 改动后执行 `NEXT_TELEMETRY_DISABLED=1 npm run build`，结果通过。
- Path Finder 路径展示去临时前缀后再次执行 `NEXT_TELEMETRY_DISABLED=1 npm run build`，结果通过。
- 本轮 Filter Panel 改动后执行 `NEXT_TELEMETRY_DISABLED=1 npm run build`，结果通过。
- 合并到 `main` 并新增 `/graph` 视图切换入口后，再次执行 `npm run test -- ua-cards-model geojson-api`，结果通过。
- 合并到 `main` 并新增 `/graph` 视图切换入口后，再次执行 `NEXT_TELEMETRY_DISABLED=1 npm run build`，结果通过；仅有仓库既有 lint warning。
- 正式部署前执行 `docker build -t code-scalpel:latest web/app`，容器内 Next build 通过；仅有仓库既有 lint warning。

## 部署验证

- feature 阶段曾将 standalone 构建部署到 `http://192.168.67.3:3002`。
- feature 阶段最终 3002 进程：`next-server`，PID `115289`。
- feature 阶段验证页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
- 分支已快进合并到 `main` 并推送远端。
- 正式前端已通过主 compose 的 `frontend` 服务部署到 `http://192.168.67.3:3000`。
- `codescalpel-frontend` 容器使用 `code-scalpel:latest` 新镜像重建并启动。
- 临时 3002 standalone 预览进程已停止；`ss -ltnp` 复查 3002 未监听。
- 3000 目标页面 `curl` 返回 HTTP 200。

## 浏览器症状级验证

使用 `frontend-verify` + Chromium 打真实 3002 endpoint。

验证结果：

- 首次访问 onboarding 可见，`Skip forever` 可关闭。
- 关闭 onboarding 后 overview 层：
  - React Flow node DOM：8 个 layer card。
  - React Flow edge DOM：6 条 layer 聚合边。
  - 右侧 Project Tour 可见。
  - header 包含 `Overview / Learn / Deep Dive`。
  - console error：0。
- 搜索 `ContextAssembler`：
  - 下拉结果：5 个。
  - 包含隐藏/聚合 symbol 结果。
  - 点击首个结果后进入 `Project Overview / Shared Packages / pkg/rag`。
  - 右侧显示 `context.go` 文件和 `ContextAssembler` 等符号列表。
  - 选中 file card 被居中，DOM 中选中节点数为 1。
  - console error：0。
- 语言切换：
  - 清空 `code-scalpel-cards-locale` 后进入页面，默认显示中文。
  - header 可见 `English` 切换按钮。
  - 点击 `English` 后切换英文，header 可见 `中文` 按钮。
  - localStorage 写入 `code-scalpel-cards-locale=en`。
  - 刷新后仍保持英文。
  - 中英文 header 高度均为 70px，没有因语言切换发生换行。
  - console error：0。
- Package detail container 折叠/展开：
  - 进入 `Project Overview / Shared Packages / pkg/rag` 后，折叠态 DOM 为 6 个 file card、0 个 symbol card、8 条边。
  - 折叠态 file card 显示 `点击展开` 提示。
  - 点击 `pipeline.go` 后，DOM 为 1 个 file card + 2 个 symbol card，符号为 `Retrieve` / `Answer`，边为 10 条。
  - 展开态 file card 显示 `点击收起` 提示。
  - 再次点击 `pipeline.go` 后，symbol card 回到 0 个。
  - 搜索 `Retrieve` 并点击结果后，自动进入 `pkg/rag`、展开 `pipeline.go`、显示 `Retrieve` symbol card 并选中节点。
  - console error：0。
- Code Viewer：
  - 在 `pkg/rag` 内点击 `pipeline.go` 并选择 `Retrieve` symbol 后，右侧信息面板显示 `打开代码`。
  - 点击 `打开代码` 后，底部 dock 出现源码查看器。
  - Code Viewer 使用归一化源码路径 `pkg/rag/pipeline.go`，页面不再暴露 `/tmp/job-.../source/...` 临时绝对路径。
  - 源码渲染 536 个 DOM 行节点，`Retrieve` 对应 3 行高亮。
  - Code Viewer 自动滚动到高亮行，高亮行处于可见区域。
  - 点击扩大按钮后，显示宽度 1120px 的 modal。
  - 第一次按 Esc 从 modal 回到 dock，第二次按 Esc 关闭 dock。
  - console error：0。
- Path Finder：
  - 从 3002 打开 Cards 视图后，搜索 `pipeline.go` 并点击结果，进入 `pkg/rag` 且展开 `pipeline.go`。
  - 点击 header 的 `路径` 按钮后，显示 `当前视图路径` modal。
  - 起点选择 `pipeline.go (文件) · pkg/rag/pipeline.go`，终点选择 `Retrieve (Method) · pkg/rag/pipeline.go`；select 选项不再暴露 `/tmp/job-.../source/...` 临时绝对路径。
  - 点击 `查找路径` 后，modal 显示 `已找到路径`，路径为 2 个节点：`pipeline.go -> Retrieve`。
  - DOM 断言：路径命中节点数为 2，路径命中边数为 1，说明高亮复用了当前 React Flow 已有节点和已有边。
  - 点击路径结果中的节点后，modal 关闭，画布存在 1 个选中节点。
  - public 资源 `/brand-icon.png`、`/brand-wordmark.png`、`/favicon.ico` 已补同步到 standalone public 目录，最终验证没有 4xx response。
  - console error：0。
- Filter Panel：
  - 点击 header 的 `筛选` 按钮后，显示 UA 风格 dropdown panel。
  - Panel 包含 `节点类型 / 复杂度 / 层级 / 边类别` 四组筛选。
  - Overview 初始可见 8 个 layer node、6 条 edge；勾选第一个 layer 后，可见 node 收窄为 1。
  - 在 layer filter 生效后打开 Path Finder，起点 select 候选数为 1，说明 Path Finder 候选节点复用同一套当前可见图。
  - 点击 `重置全部` 后，overview 恢复。
  - 搜索 `pipeline.go` 进入 `pkg/rag`，打开 Filter Panel，关闭 `contains` edge type 后，当前可见边数量下降。
  - public 资源请求正常，4xx response=0。
  - console error：0。
- 3000 正式部署后的 Map/Cards 视图切换：
  - 打开 `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph`，默认仍为 MapLibre 地图。
  - 页面左上角存在 `地图 / Cards` 切换入口，`地图` 为 active，MapLibre canvas 存在。
  - 点击 `Cards` 后，URL 变为 `/graph?view=cards`，Cards React Flow 存在，`Cards` 为 active。
  - Cards 首次 onboarding overlay 可见时，切换入口仍位于可点击层级；hit-test 命中 `地图` 按钮。
  - 点击 `地图` 后，URL 回到裸 `/graph`，MapLibre canvas 恢复，React Flow 卸载。
  - console error：0。

验证过程中的关键发现：

- `context.go` 内有 `ContextAssembler` 等符号，但在当前 symbol 渲染预算下这些符号是聚合态，不会显示为 symbol card；因此点击 `context.go` 只能选中文件并在右侧列出符号，不能作为“展开可见 symbol”的验证样例。
- 图谱中的部分 fileId 是 `/tmp/job-.../source/...` 绝对路径；文件内容 API 需要源码树内相对路径。Code Viewer 已在请求和展示前统一归一化为 `pkg/...`。

截图证据：

- `/tmp/ua-cards-overview-v7.png`
- `/tmp/ua-cards-after-contextassembler-v7.png`
- `/tmp/ua-cards-onboarding-v5.png`
- `/tmp/ua-cards-search-contextassembler-v6.png`
- `/tmp/ua-cards-locale-zh-final.png`
- `/tmp/ua-cards-locale-en-final.png`
- `/tmp/ua-cards-container-expanded.png`
- `/tmp/ua-cards-code-viewer-dock.png`
- `/tmp/ua-cards-path-finder.png`
- `/tmp/ua-cards-filter-panel.png`
- `/tmp/graph-view-switch-map-3000.png`
- `/tmp/graph-view-switch-cards-3000.png`
- `/tmp/graph-view-switch-back-map-3000.png`

## 已知剩余差距

- 目前不是逐文件复制 UA 全部组件；Path Finder 和 Filter Panel 已有基础能力，Diff 仍只有入口外观。
- Code Viewer 已有底部 dock / expanded modal / 源码加载 / symbol 行高亮；首版未接 Monaco 或 Prism 语法高亮。
- package detail 已实现 file container 折叠/展开和可见边投影；未渲染 symbol 仍按预算聚合到 file。
- 未渲染 symbol 的搜索结果会定位到所属 file，而不是直接显示 symbol card；这是当前 symbol 渲染预算下的有意取舍。
- Path Finder 当前计算的是“当前可见图”的最短路径，不是完整符号事实图的全局最短路径；这与当前 Cards 的 LOD 表达保持一致。
- Filter Panel 的 complexity 是前端 Cards 适配层按现有度量派生，不是后端原生事实字段。
