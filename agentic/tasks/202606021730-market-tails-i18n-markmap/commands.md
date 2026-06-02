# commands

task: 202606021730-market-tails-i18n-markmap

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep market.assets.type i18n.tsx` | 定位 diagram_paradigm i18n 缺口 | type/kind 中英均缺 |
| 2 | `grep listPublicDiagramParadigms market/service.go` | 定位 system 排除 + TODO | visibility='public' 硬编码 |
| 3 | `grep markmap prompts.go` | 确认 markmap 是受支持引擎 | 在引擎列表 + 有 cheatsheet |
| 4 | `go build ./pkg/api/market/ ./internal/bootstrap/` | 编译校验 | OK |
| 5 | `go test ./internal/bootstrap/ -run TestEngineSkills` | 引擎 skill 单测 | ok（7 个） |
| 6 | `tsc --noEmit` | 前端类型校验 | 0 error |
| 7 | `docker compose -p deployments build server frontend` | 构建镜像（后台） | 两镜像 Built |
| 8 | `docker compose -p deployments up -d --no-deps server frontend` | recreate（不碰 DB） | Started |
| 9 | `psql skills/diagram_templates/diagram_sets` | 验 markmap seed + 图范式分布 + 数据 | markmap=system / 范式空 / 142 |
| 10 | `psql diagram_sets source_kind=user` | 查多出的第 142 张图 | bcd27c8 fork 验证遗留(admin) |
| 11 | `psql DELETE fork 遗留` | 清测试垃圾恢复 141 | builtin 141 / user 0 |
| 12 | `curl market/assets?type=...` | API 症状验证 | paradigm=0/all=171/diagram=141 |
| 13 | `node verify_market_i18n.cjs`（puppeteer） | i18n 标签 + console error | 无 raw key / 有「图范式」/ 0 error |
