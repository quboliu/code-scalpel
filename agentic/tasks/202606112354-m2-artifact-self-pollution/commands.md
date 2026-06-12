| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/diagnose/SKILL.md && pwd && find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print` | 读取 diagnose 技能与任务模板入口 | 成功 |
| 2 | `rg -n "lexicon|README|readme|artifact|artifacts" pkg internal tests --glob '*.go'` | 定位 lexicon/artifact/readme 相关实现 | 成功 |
| 3 | `find pkg -maxdepth 3 -type f \( -name '*lexicon*' -o -name '*readme*' -o -name '*artifact*' \) -print` | 查找相关文件 | 成功 |
| 4 | `find agentic/tasks -maxdepth 1 -type d -name '2026*' \| tail -20` | 查看任务目录命名现状 | 成功 |
| 5 | `sed -n '1,260p' pkg/lexicon/extractor.go` | 阅读 lexicon README 候选抽取实现 | 成功 |
| 6 | `sed -n '1,520p' pkg/artifact/handlers.go` | 阅读 artifact handlers 与 readme prompt | 成功 |
| 7 | `sed -n '1,280p' pkg/lexicon/engine_test.go` | 阅读 lexicon 测试夹具 | 成功 |
| 8 | `sed -n '1,340p' pkg/artifact/orchestrator_test.go` | 阅读 artifact 测试夹具 | 成功 |
| 9 | `sed -n '340,760p' pkg/artifact/orchestrator_test.go` | 阅读 fake publisher 等测试工具 | 成功 |
| 10 | `sed -n '1,280p' pkg/artifact/types.go` | 阅读 artifact handler 接口类型 | 成功 |
| 11 | `rg -n "type ProjectInfoLoader|LoadProjectInfo|Space|Tree|List.*File|project_space_items|List.*Package|Package" pkg internal --glob '*.go'` | 查找可用真实结构数据源 | 成功 |
| 12 | `sed -n '1,220p' internal/models/project.go && sed -n '1,180p' internal/models/project_space_item.go` | 阅读项目与 Space 模型 | 部分失败：第二个文件不存在，Space 模型在 `internal/models/project_space.go` |
| 13 | `sed -n '74,170p' internal/models/project_space.go` | 阅读 Space item/revision 模型 | 成功 |
| 14 | `rg -n "NewReadmeHandler|ReadmeHandler|ProjectInfoLoader|LoadProjectInfo" . --glob '*.go'` | 查找 readme handler 调用方 | 成功 |
| 15 | `sed -n '1,140p' pkg/artifact/neo4j.go` | 确认 artifact 图谱依赖现状 | 成功 |
| 16 | `rg -n "Artifact.*Handler|New.*Handler|NewProcessor\(|ArtifactTrackReadme|SpacePublisher|ProjectInfo" internal pkg/cmd cmd pkg --glob '*.go'` | 查找 worker handler 注入 | 部分失败：`pkg/cmd` 不存在；输出包含目标调用方 |
| 17 | `sed -n '320,520p' cmd/worker/main.go` | 阅读 worker artifact 依赖注入 | 成功 |
| 18 | `rg -n "SourceKind|SpaceSourceGenerated|SpaceSourceSystem|artifacts/|profile_role|metadata" pkg/lexicon pkg/artifact pkg/api/space internal/bootstrap internal/models --glob '*.go'` | 确认可过滤的 AI 生成来源字段 | 成功 |
| 19 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print \| sort \| xargs -r -n1 sed -n '1,120p'` | 阅读任务模板内容 | 成功 |
| 20 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功：`202606112354` |
| 21 | `mkdir -p agentic/tasks/202606112354-m2-artifact-self-pollution` | 创建任务目录 | 成功 |
| 22 | `apply_patch` | 创建需求、现状、设计和命令记录初稿 | 成功 |
| 23 | `sed -n '1,260p' agentic/tasks/202606112354-m2-artifact-self-pollution/02-current-state.md` | 检查现状文档完整性 | 成功，发现截断 |
| 24 | `sed -n '1,260p' agentic/tasks/202606112354-m2-artifact-self-pollution/03-design.md` | 检查设计文档完整性 | 成功 |
| 25 | `tail -20 agentic/tasks/202606112354-m2-artifact-self-pollution/commands.md` | 检查命令记录 | 成功 |
| 26 | `nl -ba agentic/tasks/202606112354-m2-artifact-self-pollution/02-current-state.md \| tail -20` | 精确定位现状文档截断行 | 成功 |
| 27 | `apply_patch` | 补完整现状分析文档 | 成功 |
| 28 | `rg -n "type fakeGraphReader\|func \\(.*fakeGraphReader\|fakeCompletionProvider\|TextGeneration" pkg/lexicon pkg/artifact --glob '*_test.go'` | 查找测试 fake 类型 | 成功 |
| 29 | `sed -n '280,620p' pkg/lexicon/engine_test.go` | 阅读 lexicon fake 与测试上下文 | 成功 |
| 30 | `rg -n "type fake.*Provider\|Complete\\(ctx context.Context, req TextGenerationRequest\\)\|LoadProjectInfo" pkg/artifact -g '*_test.go'` | 查找 artifact readme 测试 fake | 成功 |
| 31 | `rg -n "func looksLikeProperNoun\|func validTerm\|func normalizeProjectPath\|isGenerated" pkg/lexicon -g '*.go' && sed -n '220,380p' pkg/lexicon/extractor.go && sed -n '1,260p' pkg/lexicon/boundary.go` | 确认 token 与 evidence 过滤行为 | 成功 |
| 32 | `apply_patch` | 新增两个回归单测的红灯用例 | 成功 |
| 33 | `GOCACHE=/tmp/go-build-cache go test ./pkg/lexicon ./pkg/artifact` | 红灯验证两个缺陷 | 失败符合预期：lexicon 泄漏 artifacts README；readme 结构接口缺失 |
| 34 | `sed -n '1,80p' cmd/worker/main.go` | 查看 worker import 与注入上下文 | 成功 |
| 35 | `sed -n '1,90p' pkg/artifact/handlers.go` | 查看 handlers import 与结构 | 成功 |
| 36 | `sed -n '440,540p' pkg/api/space/service.go` | 确认生成 Space 文件的 source_kind | 成功 |
| 37 | `rg -n "func \\(.*Client\\).*ListPackages\|ListPackages\\(\|PackageSummary\|List.*File\|List.*Contents" pkg/graph pkg/mcp pkg/api/graph --glob '*.go'` | 查找图谱包列表作为真实结构来源 | 成功 |
| 38 | `sed -n '1,180p' pkg/mcp/server.go` | 确认 MCP 已复用 ListPackages | 成功 |
| 39 | `find pkg/graph -type f -maxdepth 3 -print` | 查看 graph 包文件 | 成功 |
| 40 | `sed -n '29,185p' pkg/graph/neo4j/analysis.go` | 阅读 PackageSummary 与 ListPackages | 成功 |
| 41 | `apply_patch` | 实现证据源隔离与 readme prompt 结构接地 | 成功 |
| 42 | `gofmt -w pkg/lexicon/extractor.go pkg/lexicon/engine_test.go pkg/artifact/types.go pkg/artifact/handlers.go pkg/artifact/neo4j.go pkg/artifact/orchestrator_test.go cmd/worker/main.go` | 格式化 Go 改动 | 成功 |
| 43 | `GOCACHE=/tmp/go-build-cache go test ./pkg/lexicon ./pkg/artifact` | 相关包回归测试 | 成功 |
| 44 | `rg -n "CREATE TABLE project_space_items\|project_space_items \\(" . --glob '*_test.go' --glob '*.go'` | 检查新 SQL 字段是否影响其他测试表 | 成功 |
| 45 | `sed -n '1,220p' pkg/artifact/neo4j.go` | 复查 Neo4j 结构 loader 实现 | 成功 |
| 46 | `sed -n '300,390p' pkg/artifact/handlers.go` | 复查 readme prompt 注入路径 | 成功 |
| 47 | `GOCACHE=/tmp/go-build-cache go build ./...` | 全量构建验证 | 成功 |
| 48 | `GOCACHE=/tmp/go-build-cache go test ./...` | 全量测试验证 | 成功 |
| 49 | `sed -n '1,40p' go.mod && rg -n "Space 文件树\|DB-backed\|query Space\|Space 结构\|真实文件结构\|project_space_items" agentic/tasks/202606112354-m2-artifact-self-pollution/*.md` | 检查 Go 版本与文档措辞一致性 | 成功，发现设计文档需同步最终数据源 |
| 50 | `apply_patch` | 同步任务文档为最终 Neo4j package list 方案，并生成 04/05 文档与 `/tmp/m2-fix4-report.md` | 成功 |
| 51 | `test -s /tmp/m2-fix4-report.md && sed -n '1,220p' /tmp/m2-fix4-report.md` | 确认 `/tmp` 报告已生成且内容可读 | 成功 |
| 52 | `rg -n "DEBUG-[A-Za-z0-9]+\|\[DEBUG-" pkg cmd internal agentic/tasks/202606112354-m2-artifact-self-pollution /tmp/m2-fix4-report.md` | 检查临时 debug 标记残留 | 未命中，符合预期 |
| 53 | `apply_patch` | 补充最终命令记录 | 成功 |
