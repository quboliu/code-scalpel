# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `go build ./...` | 后端编译（glyphScale 改动后） | 通过 |
| 2 | `go test ./pkg/api/graph/` | 图谱包单测（契约保持） | ok |
| 3 | `npx tsc --noEmit` (web/app) | 前端类型检查 | exit 0 |
| 4 | `npx next lint --file MapLibreView.tsx --file style.ts` | 前端 lint | No warnings or errors |
| 5 | `docker compose -p deployments -f deployments/docker-compose.yml up -d --build --no-deps server frontend` | 主目录部署 server+frontend | 镜像 built、容器 recreated/started |
| 6 | `docker ps`（轮询 healthy） | 等待健康 | server healthy、frontend up |
| 7 | `curl .../auth/login` + geojson 拉取 + python3 对账 | 验证 glyphScale 产物（凭证仅 shell env） | 6284/6284 带 glyphScale，非一致文件 0，分布 0.55/1.13/2.4 |
| 8 | `node /tmp/vmap.cjs`（frontend-verify withPage） | 徽章 + 聚焦近景 + 聚焦网络截图与指标 | 达标，console error 0 |
| 9 | `node /tmp/vreg.cjs` | 回归：ESC 清除 | 焦点层全归 0、清除按钮消失，console error 0 |
| 10 | `node /tmp/vpkg2.cjs` | 回归：包选择（district 点击） | filter 正确、分散度面板显示、73 高亮要素 |
