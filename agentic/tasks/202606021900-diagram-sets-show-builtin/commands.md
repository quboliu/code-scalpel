# commands

task: 202606021900-diagram-sets-show-builtin

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `curl /diagrams?scope=mine/public + market` | 取证图分布 | mine=0/public=141/market=141 |
| 2 | `grep scope page.tsx` + `sed service.go` | 定位硬编码 scope=mine + default 分支语义 | applyVisibleScope=builtin OR published OR own |
| 3 | 改 `scope:'mine'→undefined` | 让 builtin 也显示 | 单行 |
| 4 | `tsc --noEmit` | 类型校验 | 0 error |
| 5 | `docker compose build frontend`（后台） | 构建 | Built |
| 6 | `up -d --no-deps frontend` | recreate | Started |
| 7 | `node verify_diagram_sets_builtin.cjs` | puppeteer 验证 | 141 卡 / 无空态 / 0 error |
