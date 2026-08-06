# commands.md — 202607110846-project-source-archive-upload

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep 上传链路（前端 API/UI + 后端路由/presign） | 取证：前端零上传入口；presigned host=minio:9000 浏览器不可达 | 成功（断点确凿） |
| 2 | puppeteer golden-path 三轮（新账号注册→建项目→上传） | 症状级体检；前两轮为脚本选择器缺陷，修正后复跑 | 成功 |
| 3 | curl -F 新端点上传 + analyze | 后端链路直证；409 fingerprint 引出状态取证 | 成功 |
| 4 | psql jobs 表 + GET /projects/:id 对比 | 揪出第二缺陷：job 全 success 但详情 analysis_status=none | 成功（详情端点不聚合元数据） |
| 5 | go test ./pkg/api/upload ./pkg/api/project + make gate | 质量门（gofmt 首次红，修正后绿） | 绿 |
| 6 | 前端 npm run check | 质量门 | 绿（624 测试） |
| 7 | docker compose build/up（server+frontend 各两轮） | 部署 | 成功 |
| 8 | E2E_BASE_URL=:8000 playwright golden-path.spec.ts | 回归钉子 | 13.2s 绿 |
| 9 | git commit（首次误在前端仓 cwd 执行，前端已 amend 修正 message 后推 main） | 提交 | 已修正 |
