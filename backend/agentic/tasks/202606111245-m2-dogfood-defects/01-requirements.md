# 需求分析

## 背景

M2 dogfooding live 实跑暴露两个真实缺陷：

1. `generation-worker` 未配置 Neo4j 时，`pkg/lexicon` 候选抽取静默返回空集，lexicon 轨以 `candidate_count=0`、`term_count=0` 成功，产出空术语册。
2. diagram 轨发布架构总览 Mermaid 源码 `.mmd` 到项目 Space 时失败，错误为 `publish diagram source file: unsupported content`。

## 目标

- Neo4j 图客户端未配置或不可达时，lexicon 抽取阶段必须返回 error，使轨道 failed 且可重试。
- 图可达但候选数为 0，并且项目图谱节点数大于 0 时，lexicon 必须 fail，并给出节点数和候选数诊断信息。
- 项目图谱节点数为 0 的真正空项目允许成功产出空术语册。
- Space 必须接受 `.mmd` Mermaid 源码作为合法文本资产，不改变文件扩展名绕过。
- 覆盖用户要求的单测：nil 图客户端 fail、非空图零候选 fail、空图空册成功、`.mmd` 写入路径。
- 执行 `GOCACHE=/tmp/... go build ./...` 与 `GOCACHE=/tmp/... go test ./...`，不运行 git/docker。
- 报告写入 `/tmp/m2-fix-report.md`。

## 非目标

- 不重写 lexicon 候选查询策略。
- 不修改 diagram 轨生成内容或改用其他扩展名。
- 不调整 readme `.md` 发布路径的语义。
- 不运行 git、docker 或依赖外部 live 环境。

## 用户故事

- 作为产物流水线使用者，我希望 Neo4j 缺失或不可达时 lexicon 轨明确失败，而不是静默成功并生成空术语册。
- 作为调试者，我希望非空图谱却抽不到候选时获得带节点数的诊断错误，能区分查询缺陷、过滤面过窄和真正空项目。
- 作为 diagram 轨使用者，我希望架构总览 Mermaid 源码以 `.mmd` 形式写入项目 Space，和 `.md` readme 发布一样稳定。

## 输入输出

- 输入：项目 ID、分析版本、Neo4j 图数据、Space 写入路径与文件内容。
- 输出：lexicon 构建结果或明确错误；Space 中合法 `.mmd` 文本文件。

## 影响范围

- `pkg/lexicon`：图读取接口、抽取 fail-closed 策略、单测。
- `pkg/api/space` 与 `internal/models`：Space 文件类型识别和上传文本白名单、单测。
- `cmd/worker` 间接受益于 `pkg/lexicon` fail-closed，不需要额外 workaround。

## 约束

- 修复必须直击根因，禁止 workaround。
- 不运行 git/docker。
- Go build/test 使用 `/tmp` 下的 `GOCACHE`。
- 文档使用新加坡中文。

## 风险

- `GraphReader` 接口增加节点计数能力，需要更新所有实现和测试 fake。
- `.mmd` 新 file kind 会影响 Space 文件列表过滤和 MIME 展示，需要保持和其他文本型图源码一致。

## 验收标准

- nil 图客户端时 lexicon build 返回错误。
- 图节点数大于 0 但候选数为 0 时 lexicon build 返回错误，错误信息包含节点数和候选数。
- 图节点数为 0 且候选数为 0 时 lexicon build 成功，空术语册合法。
- `.mmd` 通过 Space 上传路径成功写入，内容以 UTF-8 文本保存。
- `.md` readme 相关既有测试不回归。
- `go build ./...` 与 `go test ./...` 通过。
