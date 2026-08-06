# commands.md
| 序号 | 命令/工具 | 用途 | 结果 |
|---|---|---|---|
| 1 | psql doc_creation_plans 查询（两次，先误后正） | 实证 plan_json={} 锚点丢失、operation_intent 正常 | 成功 |
| 2 | grep DTO/handler/service/agent_input/markdown_patch | 定位契约错位（顶层 vs plan_json 嵌套） | 成功 |
| 3 | go test ./pkg/api/doccreation/（新 4 测 + 全包） | 单测验证 | 全绿 |
| 4 | docker compose build server && up -d | 热更部署 | healthy |
| 5 | npx playwright test -g 'B-MD' | ST 症状级转绿 | 2/2 绿 |
