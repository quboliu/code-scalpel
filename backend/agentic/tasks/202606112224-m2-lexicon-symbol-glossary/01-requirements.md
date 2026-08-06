# 需求分析

## 任务分级

P 级。原因：本任务涉及 `lexicon_terms` 数据结构、公开 API 参数、导出产物契约和前端用户入口。

## 背景

`fix/m2-lexicon-quality` 已完成概念蒸馏层与证据三层收口。现在需要把「符号册（Symbol Glossary）」作为与概念术语并列的第二子模块接回 `lexicon` 轨。

用户要求必读 `docs/adr/0020-artifact-pipeline-and-lexicon.md` §三-2 的 2026-06-12 再修订记录段；当前工作树内该 ADR 仅到 2026-06-11 accepted 版本，未找到「2026-06-12」「符号册」「Symbol Glossary」「entry_kind」等修订记录。因此本任务以用户本次消息为最新需求源，同时记录 ADR 缺段风险。

## 目标

- `lexicon_terms` 增加 `entry_kind`，取值为 `concept` 或 `symbol`，默认 `concept`。
- 概念蒸馏写入 `concept`，新增符号注解管线写入 `symbol`。
- `lexicon` artifact run 改为同一 run 内两阶段：先概念蒸馏，再符号注解；任一阶段失败则 run 失败。
- 存储替换按 `entry_kind` 分域进行，概念重跑不清符号，符号重跑不清概念。
- `/projects/:id/lexicon` 增加 `entry_kind` 过滤参数。
- 前端术语册页提供「概念术语 / 符号册」双 tab，并按子模块显示不同列。
- 导出分流：`lexicon.md/csv` 仅概念层且保留 Reconstruction Prompt；新增 `symbols.md/csv` 仅符号册。
- 补充单测：分域替换、两段式成功判定、符号截断、导出分流。

## 非目标

- 不重写概念层提示词与既有质量断言。
- 不跑 `git` 或 `docker`。
- 不做真实端到端 LLM/Neo4j 联调。
- 不修复 ADR 文件缺失的修订记录段，除非实现必须。

## 用户故事

- 作为项目读者，我能在术语册页分别查看复现级概念术语和实现级符号注解，避免两种语义混杂。
- 作为产物消费者，我能从 Space 同目录下载概念层 `lexicon.md/csv` 和符号册 `symbols.md/csv`。
- 作为系统维护者，我能重跑概念层或符号层而不误删另一层数据。

## 输入输出

- 输入：项目图谱候选、当前分析版本、LLM 概念归一输出、符号候选。
- 输出：`lexicon_terms` 中按 `entry_kind` 分域的结构化行，Space 中四个导出文件，API 与前端 tab。

## 影响范围

- 后端模型：`internal/models/lexicon_term.go`
- 术语册引擎：`pkg/lexicon`
- artifact handler：`pkg/artifact`
- API：`pkg/api/artifact`
- 前端：`web/app/src/lib/api.ts`、术语册页面
- 测试：`pkg/lexicon`、`pkg/artifact`、`pkg/api/artifact`

## 约束

- 概念层既有行为零回归，现有概念层测试断言不修改。
- `go build ./... && go test ./...` 必须全量执行，`GOCACHE=/tmp/...`。
- `web/app` TypeScript 与 build 必须执行。
- 禁止 `t.Skip`。
- 禁止运行 `git` 和 `docker`。

## 风险

- 当前 ADR 缺少用户指定的再修订段，无法参考其中精确措辞。
- 当前用户要求提到可参考 git 历史，但同时禁止运行 `git`，只能按当前代码恢复符号册。
- 既有数据库若已有旧唯一索引 `(project_id, scope, scope_ref, term)`，仅靠 GORM tag 不能自动迁移索引，因此本任务加入 bootstrap 迁移。

## 高风险附加要求

- 风险评估：数据模型新增列默认 `concept`，旧数据按概念层兼容；唯一索引改为含 `entry_kind`，允许同名概念和符号并存。
- 回滚方案：停止派发 `artifact.lexicon`，回退应用代码；数据库可保留 `entry_kind` 列和新索引，不影响旧概念查询。
- 灰度建议：先在单项目重跑 lexicon 轨，确认 `artifact_meta.files` 四个文件都登记后再扩大。
- 监控观察点：`artifact_runs.status/error_message`、`artifact_meta.symbol_glossary.truncated_count`、Space 写入失败率、`/projects/:id/lexicon?entry_kind=symbol` 响应总数。

## 验收

- 概念行均为 `entry_kind=concept`，符号行均为 `entry_kind=symbol`。
- `ListLexicon` 可按 `entry_kind` 过滤。
- store 分域替换测试通过。
- `lexicon` handler 在概念/符号两段任一失败时不置 succeeded。
- 符号册按配置阈值截断，导出符号优先。
- `lexicon.md/csv` 不含符号册；`symbols.md/csv` 不含概念层。
