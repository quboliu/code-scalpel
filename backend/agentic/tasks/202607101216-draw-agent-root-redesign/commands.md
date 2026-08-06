# commands.md — 202607101216-draw-agent-root-redesign

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | psql agent_sessions/agent_steps 查询（docker exec codescalpel-postgres） | 还原用户 drawio 失败会话 aa1f9a90 全部 7 步工具入参/错误 | 成功：拿到安全误杀/60s 超时/切引擎完整证据链 |
| 2 | grep 'potentially dangerous pattern' + grep 意图全文正则 | 定位安全过滤器 safety.go:189 并证实 step-2 命中 `exec(` | 成功 |
| 3 | 三路 Explore agent（draw 后端全链 / studio-edit / 前端三管线） | 现状深读，产出 02-current-state 底稿 | 成功 |
| 4 | grep ir_graphviz/drawio_ir/DrawioLayoutMode/current_ir 全仓 | IR 模式足迹盘点（后端 12 文件 + 前端 3 文件） | 成功 |
| 5 | git rm drawio_ir.go drawio_ir_test.go drawio_mode.go | 删除 IR 模式实现 | 成功 |
| 6 | go build ./... （多次迭代） | 铲除后编译收敛 | 最终 BUILD_OK |
| 7 | go test ./pkg/agent/tools/drawtools/...（迭代） | 首跑抓到 save_diagram ir 断言/共享 fake 缺失，修复后 | ok |
| 8 | go test ./pkg/agent -run TestSafetyClassifier | 安全收窄正/反例回归（首跑 argsStr 未定义已修） | ok |
| 9 | go test ./pkg/agent -run 'TestDrawPromptBuilder\|TestSkillPromptBuilder' | draw 专属装配无污染段 + 通用 builder 不误伤 | ok |
| 10 | go test ./pkg/agent/tools/drawtools -run 'TestEnforceEngineLock\|TestFillEngine' | 引擎锁显式报错语义回归 | ok |
| 11 | go test drawtools（prompts_test 更新后全量） | 旧「必须围栏」断言按新诚实协议改写 + 旗舰段落锁定 | ok |
| 12 | npm run gen:api（前端，两次） | openapi 删 diagram 配置后重生成；第一次误删 DiagramSetSearchMatch required 已还原 | ok |
| 13 | npm run check（前端） | lint + typecheck + 610 测试 | 全绿 |
| 14 | psql UPDATE runtime_configs generation.timeout → "5m0s" | DB 覆盖的动态 provider HTTP client 上限须 ≥ 240s 生成步预算（首次 ::text cast 报错已改 jsonb_set 直赋） | 5m0s / UPDATE 1 |
| 15 | sed deployments/docker-compose.yml DEEPSEEK_TIMEOUT 90s→300s | env 兜底与 DB 对齐 | 成功 |
| 16 | make gate | 后端全量质量门 | 见 04 |
| 17 | docker compose build server && up -d server | 部署 | 见 04 |
| 18 | puppeteer 边界矩阵 M1-M9 | 症状级验收 | 见 04 |
