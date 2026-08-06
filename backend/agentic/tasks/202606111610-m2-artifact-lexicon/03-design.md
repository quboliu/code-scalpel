# 执行单：M2（方案见 ADR 0020，本文不重复）

worktree `../code-scalpel-m2`，分支 `feat/m2-artifact-lexicon`。实施全部派 codex（gpt-5.5 xhigh），Claude 只规划/审查/验收。两趟派发：

| 趟 | 内容 | 验证门禁 |
| --- | --- | --- |
| P1 | S1 编排器+artifact_runs+job types+触发接缝；S2 enrichment 轨；S3 lexicon 两段式+存储 | go build/test 全量；幂等/隔离/批量断言齐备 |
| P2 | S4 导出+API+前端术语册入口；S5 文/表轨接线；S6 dogfooding 本仓库 | tsc+next build；live 四轨产出；术语册交用户过目 |

三高要求与铁律全部写入 codex prompt；每趟 Claude 审 diff 后 commit。

## P1 落地方案

### S1 编排器与 worker 接缝

新增 `internal/models.ArtifactRun`，以 `(project_id, analysis_version, track)` 做唯一键，状态枚举覆盖 `pending/running/succeeded/failed/skipped`，保存 `job_id`、attempt、错误、`space_item_id`、`lexicon_term_count` 与 JSON meta。`internal/models.JobType` 新增 `artifact.enrich` / `artifact.lexicon` / `artifact.readme` / `artifact.diagram`，artifact job 统一写入 `language=generation`，由 generation worker 进程中的 artifact processor 消费。

`pkg/artifact.Orchestrator.Dispatch(projectID, analysisVersion)` 在一个事务中对四轨逐条 upsert `artifact_runs`，并在尚无 `job_id` 时创建对应 job。重复 Dispatch 只返回既有 run，不创建重复 job。分析 worker 新增 `ArtifactDispatcher` 接口，成功路径在 `InsightsPrebuilder` 旁边异步调用，P1 使用分析 job UUID 作为 `analysis_version`。

### S2 enrichment 轨

`pkg/artifact.EnrichmentHandler` 通过接口读取 Neo4j embedding candidates：按可视层 label 过滤、按稳定 id 分页，批量调用 generation 侧 embedding provider，并用全局 semaphore 限制 provider 并发。写回调用 Neo4j 批量 UNWIND，provider 缺失或任一批失败直接返回错误，让 job retry 接管。若同 run 已是 succeeded，handler 返回 skipped，保证重入幂等。

### S3 lexicon 轨

新增 `internal/models.LexiconTerm`，稳定键 `(project_id, scope, scope_ref, term)`，跨版本 upsert 更新定义、别名、domain、evidence 与最新 `analysis_version`。`pkg/lexicon` 分两段：候选抽取器用批量 Neo4j 查询拿符号/类型/包名 evidence，并用一条 SQL 查询读取 Project Space README 高频专名；归一器按 scope bucket 合并候选，每桶一次 LLM 调用，prompt 模板放在独立 markdown 文件。归一输出批量 upsert 后更新 `artifact_runs.lexicon_term_count` 与 meta。

### Processor、隔离与指标

`pkg/artifact.Processor` 使用 `jobs` 的 `FOR UPDATE SKIP LOCKED` 只 claim `artifact.*` job type。每个 job 只更新自己的 `artifact_runs` 行；失败时本轨标 failed，并按 `queue.MaxAttempts` 决定重排 pending 或终结 failed，其他轨不受影响。`artifact.readme` / `artifact.diagram` handler stub 返回 skipped。`pkg/metrics` 新增每轨 duration、run status counter、attempt histogram。
