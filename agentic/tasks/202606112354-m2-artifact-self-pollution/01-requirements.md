# 01 需求分析

## 文档信息

- Task ID: 202606112354-m2-artifact-self-pollution
- 需求标题: 修复 M2 产物管线自产物回流污染
- 日期: 2026-06-11
- 负责人: Codex
- 关联需求/工单: 第七轮 dogfooding 一手证据

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 的 M2 产物管线会生成 lexicon、readme、diagram 等 Space 产物。lexicon 的项目级概念会从图谱事实和 README 类文档中抽取候选，再由 LLM 归一化。

### 1.2 触发原因

dogfooding 发现 lexicon 项目级概念的 evidence 锚定到 `artifacts/<version>/readme/project-readme.md`。该文件是 readme 轨自己生成的 AI 文档，且包含 `cmd/scalpel`、`pkg/pipeline`、`scalpel.yaml` 等仓库中不存在的路径，导致下一轮概念蒸馏忠实转述上一轮幻觉。

### 1.3 当前痛点

- README 类证据源没有隔离 AI 生成产物目录。
- readme 轨 prompt 缺少真实项目结构约束，容易编造路径。
- 模块级词条来自图谱事实，行为需要保持零回归。

## 2. 目标与非目标

### 2.1 目标

- lexicon README/文档候选扫描排除 Space 中 `artifacts/` 前缀及 AI 生成物。
- readme 轨生成项目导读时注入真实顶层结构，并要求只引用给定结构中存在的路径。
- 增加单测覆盖 artifacts 路径不进候选、readme prompt 包含目录树。
- 全量 `go build ./...` 和 `go test ./...` 通过，`GOCACHE` 使用 `/tmp`。
- 生成 `/tmp/m2-fix4-report.md`。

### 2.2 非目标

- 不重写 lexicon 归一化或边界规则。
- 不改变概念/符号双子模块既有断言。
- 不跑 git 或 docker，不提交、不推送。
- 不处理既有已污染历史产物的数据清洗。

## 3. 用户故事

1. 作为产物管线使用者，我希望 lexicon 只引用人写真源或图谱事实，以便避免 AI 产物反复自我放大。
2. 作为工程读者，我希望项目导读只引用仓库真实存在的路径，以便阅读入口可信。
3. 作为维护者，我希望模块级图谱词条行为保持不变，以便修复 README 污染时不伤及符号词条链路。

## 4. 输入与输出

### 4.1 输入

- 用户输入: dogfooding 证据与两个根因修复要求。
- 系统输入: `project_space_items` / `project_space_revisions` 中的 Space 文档、项目元信息、图谱候选与图谱 package list。
- 依赖输入: readme 轨 LLM provider、Space publisher、GORM DB。

### 4.2 输出

- 代码输出: lexicon 证据源过滤、readme prompt 结构接地。
- 测试输出: 新增单测与全量 Go 构建/测试结果。
- 文档输出: 任务文档与 `/tmp/m2-fix4-report.md`。

## 5. 影响范围

### 5.1 涉及模块

- `pkg/lexicon`: README 候选抽取。
- `pkg/artifact`: readme 轨 handler。
- `cmd/worker`: 生产环境 handler 依赖注入。

### 5.2 涉及接口

- 包内 Go 接口扩展，不涉及 HTTP API。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 只读查询 `project_space_items` 与 Neo4j package list；不改 schema，不迁移历史数据。

### 5.5 涉及部署/运维

- 常规 worker 代码发布后生效。

## 6. 约束条件

- 技术约束: 不改断既有测试断言；概念/符号双子模块行为零回归。
- 时间约束: 当前轮内完成最小闭环。
- 兼容性约束: 旧调用方应能继续使用 readme handler。
- 安全/权限约束: 不引入跨项目读取；结构查询限定 project_id。
- 操作约束: 不跑 git/docker；`GOCACHE` 使用 `/tmp`。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 过滤过严导致真实 README 被排除 | 项目级概念少量减少 | 低 | 仅排除 `artifacts/` 前缀、generated/system/profile 产物，保留仓库 README/docs |
| 结构树过长导致 prompt 膨胀 | LLM 成本与截断风险 | 中 | 只注入有限数量的顶层/浅层路径 |
| 接口扩展影响 worker 注入 | readme/diagram handler 构造失败 | 低 | 保持构造函数兼容，新增可选 `WithProjectStructure` |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | artifacts README 不进候选 | 单测证明 `artifacts/<version>/readme/project-readme.md` 不产生 readme candidate | 1 |
| AC-2 | readme prompt 有真实结构 | 单测捕获 prompt，包含真实目录树与“只引用存在路径”的约束 | 2 |
| AC-3 | 回归验证 | `go build ./...` 与 `go test ./...` 通过 | 3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，用户已给出明确修复范围。
- 是否存在阻塞: 无。
