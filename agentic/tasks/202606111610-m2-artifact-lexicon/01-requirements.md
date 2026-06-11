# 需求分析：M2 四产物流水线与术语册引擎

本趟执行 ADR 0020 的 P1 后端核心，范围为 S1+S2+S3：四轨产物编排器、enrichment 向量补写轨、术语册候选抽取与 LLM 归一存储轨。目标是在分析 job 成功后以幂等方式派发 `artifact.enrich` / `artifact.lexicon` / `artifact.readme` / `artifact.diagram` 四类 job，并由 generation worker 进程消费；文/表轨本趟只注册 job type 与 handler stub，真实接线留 P2。

用户故事：作为项目分析使用者，我希望分析完成后自动进入四产物流水线，重复触发同一分析版本不会重复执行；作为运维者，我希望单轨失败只影响本轨，失败可按队列 attempt 退避重试，并能通过 Prometheus 观察每轨状态、耗时和 attempt；作为后续 P2/API 开发者，我希望术语册已有结构化行与产物运行登记，可直接接导出和查询 API。

输入：分析成功的 `project_id` 与 `analysis_version`（P1 采用分析 job UUID 作为稳定版本键）、Neo4j 图谱实体、Project Space README 内容、generation 侧 LLM/embedding provider 配置。输出：`artifact_runs` 运行登记、enrichment 写回的 Neo4j `n.embedding`、`lexicon_terms` 结构化术语行、四轨 artifact job。非目标：不做前端、不做 API 路由、不做 lexicon.md/csv Space 导出、不接真实 readme/diagram 生成器、不改 assetcore。

验收：`go build ./...` 与 `go test ./...` 全量实际执行；覆盖编排幂等、轨间隔离、lexicon 候选确定性、归一结果 upsert 差量、enrichment 批写；完整报告写入 `/tmp/m2-p1-report.md`。约束：不跑 git/docker；不得 `t.Skip` 或删除测试糊弄；GOCACHE 使用 `/tmp`。
