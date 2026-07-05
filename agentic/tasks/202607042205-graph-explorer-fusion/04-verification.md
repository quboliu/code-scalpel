# 04 验证 — graph-explorer-fusion

- 构建/单测：`npx tsc --noEmit` 自有错误 0（余 11 个错误头为 src/__tests__ 既有债，与 main 基线一致）；vitest 106 文件 / 528 测试全过（含新增 6 个纯逻辑单测）。
- 部署：S1/S2+S3/S4+S5 分三轮 `docker compose build frontend && up -d` 到 :3000。
- live 症状级验证（puppeteer，:3000，console error 全程 0）：
  - 社区总览 50 节点/2 边渲染，节点大小/标签/minimap 正常（S1 曾修坐标尺度错配与 fitView 异步竞态两个真 bug）；
  - 社区钻取（与双击同代码路径）→ 44 节点/40 边（文件+符号+边）；
  - 全文搜索（后端全文索引化后 7ms）种子上图、实体双击拓展走通；
  - 过滤/叠加/Console 三面板逐一打开确认存在；截图留档 scratchpad f-explorer-*.png。
- 已知边界：拓展遇邻居全在场时提示无新增（正确行为）；终验脚本搜索行断言因 i18n 后 title 文案 locale 化而误报（选择器问题，非产品缺陷，截图可见列表正常）。
