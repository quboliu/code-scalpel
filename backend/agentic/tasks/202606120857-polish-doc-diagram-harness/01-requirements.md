# 需求分析

## 背景

ADR 0020 已定义 enrich / lexicon / readme / diagram 四条产物轨。lexicon 已是“确定性证据采集 → LLM 蒸馏”的两段式管线；readme / diagram 仍主要是直接拼 prompt 调 LLM，质量和 fail-closed 纪律弱于 lexicon。

## 目标

- 将 readme / diagram 轨升级为两段式：先从既有图谱事实接口采集证据，再交给智能层生成。
- 生成时支持注入写作范式 / 图范式；参数未指定时使用内置默认范式。
- 空图谱或零证据必须失败，不允许静默生成幻觉内容。
- 保持双形态登记、`artifact_runs` 语义、队列接口和既有功能不变。

## 非目标

- 不新增图查询层，不修改 Neo4j 底层 schema。
- 不改 job type、队列协议、`artifact_runs` 表结构或前端接口。
- 不连接 live 栈，不跑 Docker / compose，不做线上症状验证。

## 用户故事

- 作为工程读者，我希望 README 只基于真实包拓扑、符号和调用事实生成，避免编造目录或入口。
- 作为架构图使用者，我希望 diagram 轨基于真实包关系和热点生成总览图，而不是只凭项目描述猜测。
- 作为模板使用者，我希望可以指定范式 id，让生成结果遵循已有写作/图示方法论；未指定时也有稳定默认范式。

## 输入输出

- 输入：`ArtifactRun` 中的 `project_id`、`analysis_version`、`artifact_meta` 可选范式 id；项目基础信息；既有图谱事实接口。
- 输出：README Markdown Space 文件；Mermaid 图源 Space 文件 + DiagramSet；`HandlerResult.Meta` 中补充证据与范式信息。

## 影响范围

- 限定在 `pkg/artifact` 及 worker 中装配 artifact handler 的调用点。
- 测试限定在 `pkg/artifact`。

## 约束

- 不跑 `git`、Docker、compose；不连接 live 栈。
- 验证命令为 `go build ./...` 和 `go test ./pkg/artifact/...`。
- 文档使用新加坡中文。

## 验收标准

- readme / diagram 在零证据时 fail-closed。
- readme / diagram prompt 中包含确定性证据和范式内容。
- 未指定范式时使用内置默认范式；指定范式 id 时加载并注入。
- 既有 artifact 队列、登记、导出路径和结构化 meta 不破坏。
