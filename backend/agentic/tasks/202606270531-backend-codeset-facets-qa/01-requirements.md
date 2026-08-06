# 需求分析

## 背景

实验室前端 `web-vscode-like` 正在接入后端 codeset 浏览页和编辑器智能能力。当前后端 `GET /api/v1/projects` 只返回基础项目字段，前端只能在最多 100 条已加载数据里做轻量筛选；同时图谱编辑器链路存在 id 命名空间不互通和 QA 英文答案吞空格问题。

## 目标

- 优先修复 `graph/qa` 英文答案吞空格，让 JSON QA 响应保留 token 边界空格。
- 补齐文件图谱和 analysis API 之间的 id 桥接，让文件大纲节点可以拿到 stable id，并提升 `file-declarations` 对文件路径的可用性。
- 为 `GET /api/v1/projects` 增补分析状态、分析时间、图谱规模、语言文件数、测试文件标记、host、frameworks 和基础架构摘要。
- 支持风险可控的服务端过滤和排序：状态、规模、语言、可见性、来源、测试标记、host、framework、名称和常用 sort。
- 增加后端测试覆盖 DTO/API shape、过滤/排序、QA 拼接和 id 桥核心行为。

## 非目标

- 不改前端。
- 不做 stars、贡献者、CI、issue 等当前没有数据来源的 facet。
- 不引入大规模 worker 重构；若能从现有 jobs、fingerprints、insight snapshot 读出数据，则优先读时聚合。
- 不强依赖 Neo4j 集成环境完成所有验证；核心行为优先用现有 readmodel seam 单测锁住。

## 用户故事

- 作为 codeset 浏览页用户，我可以看到项目是否已分析、何时分析、实体规模、文件数、语言构成和是否有测试，并按这些维度筛选排序。
- 作为编辑器用户，我从文件图谱节点拿到的 id 可以直接用于 references、hover 和 entity detail 一类 analysis API。
- 作为英文用户，我在 `graph/qa` 得到的英文回答保留空格，可直接阅读。

## 输入输出

- 输入：`docs/backend-requests.md` 中 Part A / Part B 的后端请求。
- 输出：后端代码改动、任务文档、相关 Go tests 结果。

## 影响范围

- `pkg/api/project` 的 DTO、handler、service 和单测。
- `pkg/api/graph` / `pkg/graph/query` / `pkg/graph/neo4j` 的文件图谱、导航 DTO 和 QA 折叠逻辑。
- `cmd/server/main.go` 的 GORM auto-migrate 列表。

## 风险与兼容性

- `ProjectResponse` 只新增字段，不删除旧字段；旧前端继续可用。
- fingerprints 和 graph insight snapshot 缺表或无数据时，列表降级为空统计，不让基础列表失败。
- file graph 保留原 `id` 为 Neo4j element id，同时新增 `stable_id`，避免破坏依赖 element id 的现有图谱边。
- server auto-migrate 增加既有 `ProjectFileFingerprint` 模型，旧数据不需要回填；没有指纹的项目返回 `file_count=0`、`languages={}`、`has_tests=false`。

## 验收

- `graph/qa` JSON 路径的英文 delta 拼接保留空格。
- `GET /projects/:id/graph/file` 节点含 `stable_id`，边仍使用原 `id` 空间。
- `GET /projects/:id/graph/analysis/file-declarations?file=` 返回 stable id 声明，路径匹配支持精确和后缀。
- `GET /api/v1/projects` 返回新增字段，并支持本切片声明的过滤/排序。
- 相关 Go tests 通过。
