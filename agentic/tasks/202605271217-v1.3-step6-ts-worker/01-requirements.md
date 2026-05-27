# 01 需求分析

## 文档信息

- Task ID: 202605271217-v1.3-step6-ts-worker
- 需求标题: Step 6：TypeScript Compiler API worker（Node.js）
- 日期: 2026-05-27
- 负责人: Codex
- 关联需求/工单: v1.3 polyglot worker sprint Step 6

## 1. 需求背景

v1.3 polyglot worker 路线决定 TypeScript / JavaScript 不走 tree-sitter，而是使用官方 TypeScript Compiler API，以 `ts.createProgram()` 和 `ts.TypeChecker` 获取 AST 与类型解析结果。当前仓库没有 TypeScript analyzer，也没有 `LanguageTypescript` / `LanguageJavascript` 常量，本任务是首次把 TS/JS 分析能力接入 production worker。

## 2. 目标与非目标

### 2.1 目标

- 新增 Go shim analyzer `typescript-tsc`，由现有 worker fork Node.js subprocess。
- 新增 Node worker，使用 TypeScript Compiler API 分析 TS/JS source root，并向 stdout 写 `AnalysisResult` protobuf bytes。
- 支持 `language=typescript` 和 `language=javascript` 在 `CS_TYPESCRIPT_ENGINE=true` 时路由到 `typescript-tsc`。
- 新增 worker-ts Docker 镜像和 docker-compose runtime service。
- 第一阶段至少稳定产出 `CONTAINS`、`DEFINES`、`CALLS`、`IMPORTS`、`EXTENDS`、`IMPLEMENTS`。

### 2.2 非目标

- 不使用 tree-sitter 实现 TS/JS 分析。
- 不修改 `proto/ir/v1/analysis.proto` 或 ADR-0004 词表。
- 不在 Node 端接 PG queue、S3 或 Neo4j；这些继续由 Go worker 负责。
- 不跑大型 fixture；vscode-mini 等完整收口留给 Step 7。
- 不执行 git commit，改动保留在 working tree。

## 3. 输入与输出

### 3.1 输入

- 用户输入: `brief.md`、v1.3 HANDOFF、Step 3 Go shim 模板、IR proto、ADR-0004 词表、CLAUDE/AGENTS 工程纪律。
- 系统输入: worker 解压后的 TypeScript / JavaScript project root。
- 依赖输入: Node.js 22、`typescript` npm package、`protobufjs`。

### 3.2 输出

- Go analyzer 输出: `*irv1.AnalysisResult`。
- Node subprocess 输出: stdout 为 protobuf binary，stderr 为日志/诊断。
- 部署输出: `code-scalpel-worker-ts:latest` worker 镜像。
- 文档输出: `01-05` 与 `commands.md`。

## 4. 影响范围

| 范围 | 说明 |
| --- | --- |
| Go analyzer | 新增 `pkg/analyzer/typescript` shim 和单测。 |
| Analyzer router | 新增 TS/JS 语言常量和 `TypescriptEngine` 路由。 |
| 配置 | 新增 `CS_TYPESCRIPT_ENGINE`。 |
| Worker 启动 | 注册 `typescript-tsc` analyzer，并传递 engine flag。 |
| Node worker | 新增 `deployments/docker/worker-ts` TypeScript 工程。 |
| Docker/compose | 新增 worker-ts 镜像与 `worker-ts-runtime` service。 |

## 5. 约束条件

- 架构必须是 Go shim + Node subprocess + Compiler API。
- Node worker 必须使用 `ts.createProgram()` 和 `ts.TypeChecker`，不能改用 tree-sitter。
- stdout 只能写 proto bytes；所有日志必须写 stderr。
- emit 阶段要做 strong-edge self-loop drop 和 edge dedup。
- 文档使用新加坡中文。
- 用户明确要求不执行 git commit。

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| protobufjs 与 Go proto 字段命名不一致 | Go shim 无法反序列化或字段缺失 | 中 | 直接加载同一份 `analysis.proto`，用 proto 字段名构造 payload 并 e2e 解码验证。 |
| TypeChecker 对无 tsconfig 或依赖缺失项目解析不完整 | CALLS 或 type edges 覆盖不足 | 中 | 自动发现 tsconfig；无配置时扫描 `.ts/.tsx/.js/.jsx` 并允许 JS。 |
| stdout 混入日志 | Go shim proto unmarshal 失败 | 中 | Node 端封装日志到 `console.error` / stderr，stdout 只 `process.stdout.write(buffer)`。 |
| Docker build 需要 npm 下载依赖 | 镜像构建受网络影响 | 中 | 记录失败命令和原因；保留本地 npm test 作为替代证据。 |
| JS/TS import target 可能没有实体节点 | ADR target type 不合法 | 中 | 为外部 module/import 创建 PACKAGE 或 FUNCTION/METHOD 等合法节点，避免 orphan/非法类型。 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Go shim 单测 | `go test ./pkg/analyzer/typescript/...` 通过。 |
| AC-2 | Node 端测试 | `cd deployments/docker/worker-ts && npm test` 通过。 |
| AC-3 | Docker 镜像 | `docker build -f deployments/docker/worker-ts/Dockerfile -t code-scalpel-worker-ts:latest .` 成功。 |
| AC-4 | 小 fixture e2e | `function foo(){bar()} function bar(){}` 解码后有至少 2 节点和至少 1 条 `CALLS` 边。 |
| AC-5 | compose 配置 | `docker compose -f deployments/docker-compose.yml config --quiet` 通过。 |

## 8. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，brief 已明确架构与验证标准。
- 是否存在阻塞: 暂无；Docker/npm 可能受网络或 daemon 状态影响，需如实记录。
