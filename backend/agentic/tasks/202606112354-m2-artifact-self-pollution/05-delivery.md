# 05 交付总结与闭环

## 文档信息

- Task ID: 202606112354-m2-artifact-self-pollution
- 需求标题: 修复 M2 产物管线自产物回流污染
- 日期: 2026-06-11
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- lexicon README 候选 SQL 排除 `artifacts/`、`/artifacts/`、`source_kind=generated/system`、`profile_role` 非空文件。
- readme handler 新增可选 `ProjectStructureLoader`，prompt 注入真实项目结构，并明确只允许引用结构中存在的路径。
- worker readme 轨接入 Neo4j `ListPackages` 作为真实结构来源。
- 新增 artifacts README 污染回归测试与 readme prompt 结构注入测试。

### 2. 为什么这么改

- 污染来自 artifact readme 轨自产物回流，必须在 lexicon README 候选源头隔离。
- readme 轨原 prompt 没有真实路径约束，必须用代码图谱 package list 接地，避免继续生成不存在路径。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/lexicon/extractor.go` | 修复 | README 候选源隔离 |
| `pkg/lexicon/engine_test.go` | 测试 | artifacts README 不进候选 |
| `pkg/artifact/types.go` | 接口 | 新增项目结构类型与 loader 接口 |
| `pkg/artifact/handlers.go` | 修复 | readme prompt 注入真实结构与路径约束 |
| `pkg/artifact/neo4j.go` | 新增 | Neo4j package list 结构 loader |
| `pkg/artifact/orchestrator_test.go` | 测试 | prompt 包含结构树 |
| `cmd/worker/main.go` | 集成 | readme 轨注入结构 loader |
| `agentic/tasks/202606112354-m2-artifact-self-pollution/*` | 文档 | 任务闭环记录 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。

#### 4.2 接口变更

- 是否有: 有，Go 包内接口。
- 详情: 新增 `ProjectStructureLoader`，`ReadmeHandler.WithProjectStructure` 为可选注入，不改变 HTTP API。

#### 4.3 数据变更

- 是否有: 无 schema 变更。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要常规代码回滚预案。

#### 5.2 回滚方式

- 回滚本次代码改动并重跑 artifact tracks。已生成的脏 readme 产物需另行删除或标记。

### 6. 已知限制

- 不清理历史已污染 lexicon/readme 产物。
- 未启动真实 worker/Neo4j 做服务级冒烟，因用户明确要求不跑 docker。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| 证据源隔离 | 是 | artifacts/generated/system/profile 文档不进 README 候选 |
| readme 轨接地 | 是 | prompt 注入 Neo4j package list 并禁止引用不存在路径 |
| 单测 | 是 | 两个新增回归测试通过 |
| 全量验证 | 是 | `go build ./...` 与 `go test ./...` 通过 |
| `/tmp` 报告 | 是 | `/tmp/m2-fix4-report.md` 已生成 |
| 不跑 git/docker | 是 | 未执行 git/docker 命令 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 是 | `TestExtractorIgnoresGeneratedArtifactReadmeCandidates` |
| AC-2 | 是 | `TestReadmeHandlerPromptIncludesProjectStructure` |
| AC-3 | 是 | `GOCACHE=/tmp/go-build-cache go build ./...` 与 `go test ./...` 通过 |

### 9. 验证证据汇总

- 相关包测试通过。
- 全量构建通过。
- 全量测试通过。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 历史污染数据未清理 | 旧 analysis version 仍可能展示脏结果 | 否 | 后续单独做数据清理或重跑产物 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 建议。
- 发布条件: 常规 CI 通过。
- 灰度建议: 先观察 readme/lexicon artifact track 成功率与生成内容抽样。
- 监控观察点: readme track 失败率、lexicon concept 数量、artifact_meta 文件发布状态。

### 12. 后续待办

- 评估是否需要清理第七轮 dogfooding 已产生的脏 readme/lexicon 产物。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
