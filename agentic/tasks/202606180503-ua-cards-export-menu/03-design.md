# 03 方案设计

## 候选方案

### 方案 A：直接在 `CardsExportMenu.tsx` 里追加 PNG/SVG/JSON

- 优点：改动最少。
- 缺点：组件会继续膨胀，导出内容难测试。

### 方案 B：新增 Cards export lib

- 把 overview JSON、nodes CSV、edges CSV、current graph JSON、clean SVG 构建抽到纯函数。
- `CardsExportMenu` 只负责读取 React Flow instance、调用 builder、触发下载。

### 方案 C：引入第三方 html-to-image

- 优点：更接近屏幕截图。
- 缺点：新增依赖，可能导出 UI chrome，且当前目标是 UA 的干净 graph export。

## 最终方案

采用方案 B。它和 UA 的策略一致：导出干净 graph，而不是截整个页面；同时把数据构建从 UI 中抽离，形成可测试 Module。

## 变更点

- 新增 `cardsExportPayloads.ts`
  - `buildCardsOverviewExport`
  - `buildCardsNodesCsv`
  - `buildCardsEdgesCsv`
  - `buildCardsCurrentGraphExport`
  - `buildCardsCleanSvg`
  - `downloadBlob` / `downloadText`
- 改造 `CardsExportMenu`
  - 使用 `useReactFlow` 读取当前 nodes/edges/viewport。
  - 新增 PNG、SVG、当前视图 JSON 菜单项。
  - 保留既有 overview/nodes/edges。
- 更新 locale
  - 增加 PNG/SVG/current graph JSON 的中英文文案。
- 增加单测
  - CSV escaping。
  - Overview/current graph JSON 结构。
  - SVG XML escaping 与 bounding box。

## 兼容性

- 既有 test id 保留。
- 新增 test id：
  - `ua-cards-export-graph-png`
  - `ua-cards-export-graph-svg`
  - `ua-cards-export-graph-json`
- 既有导出文件名保留。

## 回滚方案

如出现问题，可删除新增菜单项并把 `CardsExportMenu` 恢复为上一提交内联 helpers。由于不涉及后端和数据结构，回滚风险低。

## 验证方案

- `git diff --check`
- `cd web/app && npm run test -- ua-cards-export-menu ua-cards-command-registry ua-cards-shortcut-registry`
- `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build`
- 部署 frontend 到 3000
- `frontend-verify`：
  - 打开 ExportMenu。
  - 验证 6 个导出项存在。
  - 触发 SVG 和 current graph JSON 下载事件。
  - console error 为 0。
