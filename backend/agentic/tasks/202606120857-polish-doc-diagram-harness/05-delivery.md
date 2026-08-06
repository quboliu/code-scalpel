# 交付总结

本任务已闭环。readme / diagram 两轨已从旧的项目信息直发 prompt 升级为“确定性图谱证据采集 → LLM 单次生成”的两段式实现。

## 实施内容

- 在 `pkg/artifact` 新增 `ProjectEvidence` / `ProjectEvidenceLoader`，统一表达包拓扑、包间关系、热点和摘要统计。
- 扩展 `Neo4jProjectStructureLoader`，复用既有 `ListPackages`、`GetProjectInsights`、`GetPackageGraph` 采集证据，不新增图查询层。
- README handler 改为先加载证据并 fail-closed，再注入写作范式生成。
- Diagram handler 改为先加载证据并 fail-closed，再注入 Mermaid 图范式生成。
- 新增 `ParadigmLoader` 接口；worker 侧实现 GORM loader，读取现有 `document_template_versions.body_markdown` 与 `diagram_template_versions.body_markdown`。
- 支持从 `ArtifactRun.ArtifactMeta` 指定 template / paradigm id；未指定时使用内置默认范式。
- 保持 artifact 队列、job type、`artifact_runs` 状态语义、README 路径、DiagramSet + Space 双形态登记不变。

## Harness 结论

本轮没有把 readme / diagram 接入完整 `pkg/agent` 统一 Harness。原因是 artifact 轨属于后台单发生成，证据已由确定性阶段一次性采集，不需要模型动态 tool-use；完整 Harness 会额外引入 session / surface / tool registry 语义，成本与风险不成比例。差距是缺少统一会话轨迹和 tool-use 审计；已在 `HandlerResult.Meta["harness"]` 中标注当前为 `direct_completion`。

## 验证结果

- `GOCACHE=/tmp/go-build-cache go test ./pkg/artifact/...`：通过。
- `GOCACHE=/tmp/go-build-cache go build ./...`：通过。

## 遗留风险

- 范式参数目前通过 `ArtifactRun.ArtifactMeta` 读取；队列和 API 语义按要求未改，因此外部如何写入该 meta 仍取决于现有调用方后续接线。
- 当前生成仍是 direct completion，不具备统一 Harness 的完整轨迹存储。
