# commands

task: 202606021500-builtin-diagrams-market-home

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `psql … GROUP BY source_kind, owner_id` | 确认 141 张全为 builtin / owner_id NULL | builtin\|NULL\|141 |
| 2 | `curl /api/v1/diagrams?scope=mine/public` | 定位 scope 行为 | mine=0 / public=141 |
| 3 | `curl /api/v1/market/assets?type=diagram` | 确认 Market 排除 builtin | total=0（修复前） |
| 4 | `grep` market/diagramset service | 定位谓词根因 | listPublicDiagrams 硬编码 source_kind=user |
| 5 | `go build ./pkg/api/market/` | 编译校验 | OK |
| 6 | `tsc --noEmit` | 前端类型校验 | market/diagram-sets 无错误 |
| 7 | `docker compose build server` | 构建 server 镜像 | Built |
| 8 | `docker compose build frontend` | 构建 frontend 镜像 | Built |
| 9 | `docker compose up -d --no-deps server frontend` | recreate live（不碰 DB） | Started |
| 10 | `curl market/diagrams + psql count` | 症状级验证 | market diagram=141 / mine=0 / 141 图 45 文 |
| 11 | `node _verify.js`（puppeteer） | 前端渲染 + console error | 两页 0 error，UI 正确 |
