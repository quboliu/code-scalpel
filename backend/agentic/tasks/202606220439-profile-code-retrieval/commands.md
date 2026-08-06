# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | grep/read retriever.go / context.go / router.go | 摸清 RAG 能力（HybridRetriever / ContextAssembler）+ 接线模式 | 检索+源码装配已就绪，未接 profile |
| 2 | read cmd/worker buildArtifactHandlers | worker 可用依赖 | neo4j/embedding/s3 齐备 |
| 3 | Edit types.go/handlers.go | CodeContextProvider + ProfileHandler 接入 + seed 派生 + prompt 注入 | 见 03 |
| 4 | Edit cmd/worker/main.go | ragCodeContextProvider 适配器 + 接线 | 编译 OK |
| 5 | 新增 codecontext_test.go | 单测（seed/注入/fail-open）| 初版 NoSource 断言被「或代表性源码」误绊→改条件化后全绿 |
| 6 | go vet/test/build ./... | 校验 | 通过 |
| 7 | cypher：dogfood 实体 file 属性 + read GetContentByProjectID | 查源码取用可行性 | **A7 绝对路径会查不到源码** → 加 normalizeSandboxSourcePath |
| 8 | Edit main.go：normalizeSandboxSourcePath | 还原沙箱路径 | OK |
| 9 | docker compose build worker ×2 | rebuild（含路径修复）| exit 0 |
| 10 | up -d --no-deps worker generation-worker | recreate | Started |
| 11 | login + profile rerun + 轮询 | 重生成 dogfood profile | 新 run 306f9bd7 succeeded |
| 12 | psql：artifact_runs（按 project+track）+ code_context meta + revision content | 症状级核验 | retrieved:true/6 查询/5594 字符；4 go 块、7 干净 file:line、0 /tmp 泄漏 |
| 13 | grep content：file:line / go 块 | 坐实真实源码 + 引用 | RustAnalyzer.Analyze 真实实现 |

> 排查：profile rerun 每次新建 run id，初按硬编码旧 id 误判；改按 project+track 取最新 run。neo4j 密码容器内自取。
