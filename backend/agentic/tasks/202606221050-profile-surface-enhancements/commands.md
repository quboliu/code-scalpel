# commands —— profile-card 呈现面增强（A+B）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `codex exec -s read-only "<设计评审>" < /dev/null` | codex 设计门：对抗式评审 03-design 6 对抗点 | 成功，逐条 rebuttal（BE2/BE5 砍、BE4 改、FE2 同页多面板、契约先行） |
| 2 | `docker exec codescalpel-neo4j cypher-shell ...`（多次，密码走容器 env 不回显） | live 实测：CALLS position 覆盖率/泄漏、类型关系 schema、接口建模、导出符号面 | position in-repo 99.3% 但带沙箱前缀；接口零出边；Tool 55 实现者 |
| 3 | `go test ./pkg/analyzer/golang/ -run TestRelativize -v` | P0-a A7+ 边 position 相对化单测 | PASS（3 测试） |
| 4 | `go build ./pkg/graph/neo4j/ ./pkg/artifact/ ./pkg/analyzer/golang/` | 各阶段增量编译验证 | BUILD_OK |
| 5 | `go test ./pkg/graph/neo4j/ -run TestRankKeyFlows -v` | P0-b 去星形排序单测 | PASS（3 测试） |
| 6 | `go test ./pkg/artifact/ -run 'TestBuildClassDiagram\|TestRenderKeyFlowDiagrams\|TestFlowEdgeDisplayPosition' -v` | BE1/BE3 渲染单测 | PASS |
| 7 | `go test -race ./pkg/artifact/ ./pkg/graph/neo4j/ ./pkg/analyzer/golang/` | 全量 race 测试 | ok（3 包） |
| 8 | `go build ./...` + `go test ./pkg/artifact/ ./pkg/graph/neo4j/` | 全仓编译 + 改动包测试 | BUILD_OK，全 PASS（orchestrator fixture 补 TypeRelations/InterfaceBoundary 后 10 节命中） |
| 9 | Agent（general-purpose，后台 worktree-free）| FE 流并行：三面板/页内 QA/scroll-to-line/图谱深链 | 完成，5 文件 tsc 干净（6 error 全在无关 __tests__） |
| 10 | `codex review --uncommitted < /dev/null` | codex review 门：对抗式审 BE+FE diff | 运行中 |
| 11 | `docker compose -p deployments -f deployments/docker-compose.yml build worker server frontend` | 重建镜像（analyzer A7+/composer/FE） | 运行中 |

> 失败记录：① `codex review --uncommitted "<prompt>"` 报 `--uncommitted` 不能与 PROMPT 并用 → 改用纯 `--uncommitted`。② orchestrator_test 期望 10 节但条件节因 fixture 无证据被跳过得 8 → fixture 补 TypeRelations/InterfaceBoundary。
