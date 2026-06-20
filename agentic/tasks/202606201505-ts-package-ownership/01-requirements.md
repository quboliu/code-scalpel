# 01 需求分析

## 文档信息

- Task ID: 202606201505-ts-package-ownership
- 需求标题: 修复 TypeScript 分析器包归属错乱（编译器 lib 文件污染项目文件集）
- 日期: 2026-06-20
- 任务级别: P（分析产物结构变更，影响 Neo4j 图谱与下游 Cards 结构视图）

## 1. 背景

zod（TypeScript monorepo）经分析后，结构图把 **345 个文件全部归到同一个 package**，且该
package 的目录路径被解析成 `../../../opt/worker-ts/node_modules/typescript/lib`——也就是
TypeScript **编译器自带的 lib 目录**。连编译器自身的 `lib.*.d.ts` 声明文件都混进了 zod 的项目
文件集。zod 真正的内部包（`packages/zod/src/...`、`packages/docs/...`、`packages/bench/...`）
全部丢失/归错。

对照 Go 项目（dogfood 自身仓库）包归属正常（`pkg/agent`、`internal/bootstrap` 等真实相对目录），
说明问题特定于 **TypeScript 分析器的产物**，不是下游图谱构建的通用缺陷。

## 2. 目标与非目标

### 目标

- 每个 TS 源文件归到它 **真实的 package**（按目录结构推导），不再全塞进单一 package。
- **排除** 编译器自身与外部依赖文件（`node_modules/**`，尤其 `node_modules/typescript/lib`
  的 `lib.*.d.ts`）出项目文件集；与 Go 分析器「外部依赖不产出项目 FILE 节点」的处理对齐。
- 与下游 `code_graph_builder` 既有的「package 分组 = 文件目录」约定保持一致，使结构视图能按
  真实子目录分组。
- 通用算法，不硬编码任何项目（zod / 具体路径 / 具体包名）专属规则。

### 非目标

- 不改下游 Go 图谱构建逻辑（`pkg/api/graph/*`）——它对 Go 已正确，根因在 TS 产物侧。
- 不改 proto / 数据库结构 / 公共 HTTP 接口。
- 不扩展 TS 分析器的边类型 / 调用图语义（仅在「外部调用目标」处做必要的归属修正）。
- 不在本任务内做 live 重分析（由主持方执行 live 验收）。

## 3. 用户故事

- 作为查看 TS 项目结构图的用户，我希望看到按真实目录组织的多个 package（如 `packages/zod/src`），
  而不是一个塞了 345 个文件、还指向 TS 编译器 lib 目录的假 package。
- 作为消费图谱的 Agent，我希望 FILE 节点只包含被分析项目的代码，不含编译器/第三方依赖的
  `.d.ts`，避免把工具链文件误判为项目资产。

## 4. 输入输出

- 输入：被分析项目根目录（已解压的 source 目录），由 `pkg/analyzer/typescript` 以 subprocess 方式
  传给 Node worker（`deployments/docker/worker-ts/index.ts`）。
- 输出：`AnalysisResult` proto（nodes/edges/metrics）。本任务影响其中：
  - PACKAGE 节点：由「单一根 package」变为「每目录一个 package」。
  - FILE 节点与 `PACKAGE→FILE CONTAINS` 边：每文件挂到其目录 package；外部 `.d.ts` 不再产出
    项目 FILE 节点。

## 5. 影响范围

- `deployments/docker/worker-ts/index.ts`（根因所在；包归属与外部文件排除逻辑）。
- 下游消费：Neo4j 写入（`pkg/graph/neo4j/writer.go` 将 `location.file_path` 写入 `file` 属性）、
  Cards 结构视图分组（`pkg/api/graph/code_graph_builder.go`）。这些 **无需改动**，但产物形状变化会
  让它们对 TS 项目产出正确分组。
- `pkg/analyzer/typescript/analyzer_test.go`：补充 Go 侧契约测试。

## 6. 约束

- 直击根因，不优雅降级，不硬编码项目专属规则。
- 每个格式假设必须在真实代码/数据里验证（本仓库近期多次因格式假设翻车）。
- 不跑 docker compose / 不部署 / 不重新分析项目。
- 不 git push。

## 7. 风险

- 产物结构变化（单 package → 多 package）属于 **分析输出契约变更**，需确认下游分组逻辑兼容
  （已在现状分析中验证：下游本就按文件目录分组，单 package 是它收不到的退化输入）。
- 「丢弃外部调用目标」可能减少少量 CALLS 边（指向 `Array.map`、`console.log` 等编译器 lib 函数）。
  需确认这些边本就是被错误物化为项目符号的噪声，且 Go 分析器同样过滤外部调用目标。

## 8. 验收标准

- 每个 TS 文件的 package = 其相对源根的目录；monorepo 多包结构得到保留（多 package 节点）。
- 外部 `node_modules` / 编译器 lib 的 `.d.ts` 不出现在任何项目 package 的 FILE 集合里。
- `go build ./...` 通过；`go test ./pkg/analyzer/typescript/...` 全绿（含新增包归属单测）。
- gofmt / go vet 干净。
- 不引入硬编码项目专属规则。
