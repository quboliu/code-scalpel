# 05 交付总结

本切片完成 Cards ExportMenu 的 UA 能力补齐：在既有 overview JSON、nodes CSV、edges CSV 基础上，新增当前图 PNG、当前图 SVG、当前视图 JSON 三种导出。

实施内容：

- 新增 `cardsExportPayloads.ts`，集中实现 overview/current graph JSON、nodes/edges CSV、clean SVG 和下载 helper。
- `CardsExportMenu` 改为读取 React Flow 当前 nodes/edges/viewport，并提供 PNG/SVG/current JSON 导出。
- 保留既有 overview JSON、nodes CSV、edges CSV test id 和行为。
- `locales.ts` 补齐新增导出项的中英文文案。
- 新增 `ua-cards-export-menu.test.ts`，覆盖 CSV/JSON/SVG 构建逻辑。
- 更新 UA parity matrix，将 ExportMenu 标记为 PNG/SVG/JSON 基础能力已完成。

验证结论：

- 相关单测通过。
- Next build 通过。
- Docker frontend 镜像构建通过并已部署到 3000。
- 真实浏览器验证通过：6 个导出项存在，current graph JSON 与 SVG 生成实际 Blob 内容，console error 为 0。

闭环结论：本需求已完成并部署到 3000。后续可以继续优化导出 SVG/PNG 的视觉精度，例如补节点类别样式、边标签和当前主题配色。
