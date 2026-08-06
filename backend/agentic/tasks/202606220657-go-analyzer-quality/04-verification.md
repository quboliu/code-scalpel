# 04 验证

## A7 文件路径相对化（已完成 + live 坐实）
- 单测 `relpath_test.go`：绝对→相对、已相对不动、源根外保持、空/nil。全 golang 包测试 8.3s 通过、全仓 build OK。
- live：dogfood go re-analysis（job 17eb56f2 success）后图谱 `file` 属性全相对（`proto/ir/v1/analysis.pb.go`、`pkg/analyzer/...`），`STARTS WITH "/tmp/job-"` = **0**。
- profile 重生成：正文 file:line 全相对（`pkg/analyzer/golang/analyzer.go:56` 等）、`/tmp` 泄漏 0 → 切片5 深链 path 干净。
- 切片2 的 normalizeSandboxSourcePath 工作绕过已删（dead）。

## 架构图 main 标签消歧（dup-main，已完成 + live 坐实）
- 渲染层 nodeLabel：main/空名用目录短名。无需 reseed（worker 重建 + profile 重生成即生效）。
- live：架构图节点标签 `bench-neo4j` / `bench-worker`（原重复 "main" 消除）。

## source-scoping / insights 外部依赖伪包（待办，已定范围，见 05）
A7 不改方法 qn，跨包派生 `(`-端点仍 ~6.7%（全为外部 dep）。架构图仍含 runtime/golang.org dep 噪音边（对标评测 gap#2 坐实）。此为剩余 Go 质量项，需单独 reseed + 非破坏性 external 标记设计（见 05）。

## source-scoping（跨包调用 file 过滤，已完成 + live 坐实）
- crossPackageCallsQuery 加 `coalesce(src/dst.file,'')<>''` + `NOT Deleted`。一处净化 profile 架构图 + insights UI 跨包面板（共享查询），不动 library 分析（entityLibraryExpr 独立）。reseed-free。
- live（恢复栈后 dogfood 重生成）：架构图节点全项目包（neo4j/javajdt/treesitter/analyzer/bench-neo4j…），**外部噪音（runtime/crypto/golang.org/unsafe/reflect）= 0**；cypher 实测 2447 项目内对保留、runtime.*/crypto.* no-file 外部对剔除。
- 注：剩余 agentic/tasks/* 的 example main 包仍在（in-project，非外部噪音）；如要进一步排 examples/tests 是更深的 analyzer source-scoping，另议。

## 环境事件（恢复，无数据丢失）
会话中途 /exit+恢复触发栈重建，容器按存量配置绑旧仓库路径（仓库已移 Aranya/）→ server Exit 127（.api_key 挂载失败）+ DB 看似空（绑旧空目录）。诊断为路径移动，非代码。从当前路径 `docker compose -p deployments down + up` 重启 → 绑定落回当前 .data（neo4j 2.37M 节点/minio/postgres 14 项目全在）→ server Healthy、A7 相对路径存活、dogfood 52661 active 实体完好。**无数据丢失。**
