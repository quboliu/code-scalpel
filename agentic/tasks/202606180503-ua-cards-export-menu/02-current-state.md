# 02 现状分析

## 当前 Cards 实现

- `CardsExportMenu.tsx`
  - 负责打开/关闭 dropdown。
  - 内联 `modelOverviewPayload`、`modelNodesCsv`、`modelEdgesCsv`、`rowsToCsv`、`downloadText`。
  - 仅提供：
    - overview JSON
    - nodes CSV
    - edges CSV
- `CardsHeader.tsx`
  - 把 `CardsExportMenu` 放在 header 右侧，受 `exportMenuOpen` 控制。
- `cardsCommandRegistry.tsx`
  - Export action 只负责打开菜单。

## UA 对照

UA `ExportMenu.tsx` 提供：

- `exportPNG`
- `exportSVG`
- `exportJSON`

实现策略：

- 读取 React Flow instance 的 nodes/edges。
- 根据 node bounding box 构造干净 SVG。
- PNG 由 SVG 转 Image，再画到 canvas 后下载。
- JSON 导出当前筛选后的 graph。

## 已知问题

- Cards 不能导出当前可见图为图片，和 UA 能力不一致。
- 导出 payload 构建逻辑全在组件内，缺少单测。
- 现有 overview JSON 与 UA graph JSON 不是同一种东西，不能替代当前视图 JSON。

## 关键路径

1. 用户点击 Export 按钮或命令面板 Export action。
2. `CardsExportMenu` 打开。
3. 用户选择格式。
4. 浏览器生成 Blob，通过 `<a download>` 触发下载。

## 上下游影响

- 上游：React Flow Provider 提供当前可见 nodes/edges/viewport。
- 下游：浏览器下载机制。
- 测试：纯 payload/SVG 函数可单测；真实浏览器用 download event 验证菜单项能触发下载。
