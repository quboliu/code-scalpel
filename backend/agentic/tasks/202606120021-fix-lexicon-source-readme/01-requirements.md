# 需求分析：修复术语引擎项目级源码 README 候选源缺失

## 背景

code-scalpel dogfooding 终版验证发现，lexicon 项目级概念桶只从项目 Space 中读取 README 候选。被分析项目的 Space 通常只含系统自产 `artifacts/`，这些产物已被正确过滤，导致项目级概念桶没有 README/文档候选，最终可能产出 0 条项目级概念。真实的人写项目文档存在于上传的 `source.zip` 源码包内，例如仓库根 `README.md` 与 `docs/` 下 Markdown。

## 目标

- 项目级 README/文档候选改为优先从项目源码文件读取。
- 复用既有 `pkg/api/files.Service` 的 `GetContentByProjectID` / `GetTreeFlat` 通道，不新增读取 source.zip 的并行实现。
- 采集仓库根 `README.md` 与 `docs/` 顶层 `*.md`，并设置数量与单文件大小上限。
- 保留 Space 人写文档作为补充源，继续过滤 `artifacts/` 与 generated/system 文档。
- `evidence.source` 区分源码文档与 Space 文档：`source_readme` / `space_doc`。
- 补单测覆盖源码 README、docs 顶层与上限截断、artifacts 过滤回归。

## 非目标

- 不重写术语归一 prompt。
- 不调整双子模块 symbol glossary 的既有断言。
- 不改数据库 schema、公共 HTTP API、鉴权、Docker、部署脚本。
- 不运行 git 或 docker。

## 用户故事

- 作为项目维护者，我希望术语引擎读取上传源码包里的 README 和 docs 文档，以便项目级架构概念能进入候选桶。
- 作为术语册消费者，我希望 evidence 能区分源码原文与 Space 文档，方便判断词条来源可信度。
- 作为维护者，我希望已过滤的 generated artifacts 不重新污染候选，避免自生成文档反哺术语册。

## 输入输出

- 输入：项目 ID、源码 zip 中的文件树与文本内容、项目 Space 中的人写 README/文档、图谱候选。
- 输出：补充后的 project scope lexicon candidates，evidence 带 `source_readme` 或 `space_doc`。

## 影响范围

- `pkg/lexicon`：候选抽取器依赖与 README/docs 采集逻辑。
- `cmd/worker`：lexicon engine 装配 files service。
- `pkg/lexicon` 单测。

## 约束

- `go build ./... && go test ./...` 必须全量通过，`GOCACHE` 使用 `/tmp`。
- 报告写入 `/tmp/m2-fix5-report.md`。
- 不运行 git/docker。

## 风险

- 直接读取源码 zip 可能引入大文档导致 token 候选暴涨，需要文件数量、文件大小、候选数量三层上限。
- 源码读取失败不能让 Space 补充源失效；但真实装配应在 worker 可用时注入 provider。
- evidence.source 改名可能影响 normalizer 的证据锚定逻辑，需保证已有 `graph` 和新 source 都可被接受。

## 验收标准

- 源码根 `README.md` 中的项目级术语能进入候选。
- `docs/` 顶层 `*.md` 被采集，子目录不采集，数量/大小上限生效。
- Space 的 `artifacts/` generated README 仍不会进入候选。
- 既有 symbol glossary / 双子模块行为不回归。
- `go build ./...` 和 `go test ./...` 全量通过。
