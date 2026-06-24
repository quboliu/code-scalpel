# 03 方案设计

## 文档信息

- Task ID: 202605271217-v1.3-step6-ts-worker
- 需求标题: Step 6：TypeScript Compiler API worker（Node.js）
- 日期: 2026-05-27
- 负责人: Codex

## 1. 设计目标

- 用 Go shim fork Node.js worker，把 TS/JS 分析接入现有 production worker。
- Node 子进程只执行 Compiler API 分析和 IR proto 编码，不参与 queue/S3/Neo4j。
- TypeScript 与 JavaScript 共享 `typescript-tsc` analyzer。
- Docker 镜像包含静态 Go worker binary、Node runtime 和编译后的 `/opt/worker-ts/index.js`。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | Go shim + Node subprocess + Compiler API | 符合 brief，复用现有 worker 基础设施，TypeChecker 可解析 calls。 | 需要处理 npm/proto 编码和 stdout/stderr 边界。 | 是 |
| B | Go 内嵌 tree-sitter TS analyzer | 实现较轻。 | 明确违反 brief，缺少 TypeChecker。 | 否 |
| C | Node 全量 worker 直接接 PG/S3/Neo4j | 单语言进程自洽。 | 重复基础设施客户端，偏离 v1.3 shim 架构。 | 否 |

## 3. 最终方案

### 3.1 Go 侧

- 新增 `pkg/analyzer/typescript`：
  - `Analyzer` 实现 `analyzer.Analyzer`。
  - 默认配置 `NodeCmd=node`、`ScriptPath=/opt/worker-ts/index.js`、`Timeout=30m`。
  - 执行 `node <script> --source <rootDir> --emit proto`。
  - stdout 读取 protobuf binary 后 `proto.Unmarshal` 到 `irv1.AnalysisResult`。
  - stderr 写 Go log，失败时追加尾部 stderr 便于诊断。
- `pkg/analyzer/analyzer.go` 新增:
  - `LanguageTypescript = "typescript"`
  - `LanguageJavascript = "javascript"`
  - `SupportedLanguages()` 返回新增语言。
- `EngineFlags` 新增 `TypescriptEngine bool`：
  - `typescript|javascript` 且 `TypescriptEngine=true` 时选择 `typescript-tsc`。
  - engine analyzer 缺失时回退到 registry 里对应语言 analyzer；若仍缺失返回 nil。
- `WorkerConfig` 新增 `CS_TYPESCRIPT_ENGINE`。
- `cmd/worker/main.go` 注册 `typescript-tsc` 并传递 flag。

### 3.2 Node 侧

- 新增 `deployments/docker/worker-ts` npm 工程：
  - `index.ts` 解析 `--source` 与 `--emit proto`。
  - 自动发现 `tsconfig.json`；没有时递归扫描 `.ts/.tsx/.js/.jsx`，跳过 `node_modules`、`.git`、`dist`、`build`。
  - 使用 `ts.createProgram()` 和 `program.getTypeChecker()`。
  - 使用 `protobufjs` 加载仓库同源 `analysis.proto` 并编码 `AnalysisResult`。
- 节点策略：
  - source root 产 `PACKAGE` 节点，source file 产 `FILE` 节点。
  - class/interface/enum/function/method/field/parameter 产对应节点。
  - 外部 import module 产 `PACKAGE` 节点；无法落到本地 declaration 的类型引用可按类型名产合法类型节点。
- 边策略：
  - `PACKAGE -> FILE`、`FILE -> top-level declaration` 产 `CONTAINS`。
  - `CLASS/INTERFACE/ENUM -> METHOD/FIELD` 与 `FUNCTION/METHOD -> PARAMETER` 产 `DEFINES`。
  - `ImportDeclaration` 产 `IMPORTS`。
  - heritage clause 产 `EXTENDS` / `IMPLEMENTS`。
  - `CallExpression` 通过 `checker.getResolvedSignature()` 找 callee declaration，产 `CALLS`。
  - 参数与返回类型按可解析程度产 `ACCEPTS` / `RETURNS`。
- emit 清洗：
  - edge key 去重。
  - drop self-loop。
  - 对 `ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE` 等 to-one 风险边按 source keep-first。
  - 所有 worker 直接产出的边加 `properties.provenance=static`。

### 3.3 Docker / compose

- 新增 `deployments/docker/worker-ts/Dockerfile`：
  - `ts-builder`: `node:22-alpine` 执行 `npm ci` 和 `npm run build`。
  - `go-builder`: `golang:1.25.5-bookworm`，用 cgo 静态链接编译 worker binary；原因是 `cmd/worker` 仍 blank import treesitter，而 treesitter Go bindings 依赖 cgo，不能用 `CGO_ENABLED=0`。
  - `runtime`: `node:22-alpine`，安装 `git`/`ca-certificates`，复制 worker binary、dist、node_modules、proto。
- 新增 `.dockerignore` 降低 Docker context。
- `deployments/docker-compose.yml` 新增 `worker-ts-runtime`：
  - `LANGUAGE=typescript`
  - `CS_TYPESCRIPT_ENGINE=true`
  - image `code-scalpel-worker-ts:latest`
  - port `9094:9091`

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `pkg/analyzer/typescript` | Go shim analyzer 与测试。 |
| 代码 | `pkg/analyzer/analyzer.go` / `router.go` / tests | TS/JS 常量与路由。 |
| 代码 | `internal/config/config.go` / tests | 新增 env flag。 |
| 代码 | `cmd/worker/main.go` | 注册 TS analyzer。 |
| Node | `deployments/docker/worker-ts` | Compiler API worker、npm 配置、测试。 |
| 部署 | `deployments/docker-compose.yml` | 新增 TS runtime service。 |
| 文档 | task 目录 | 补验证、交付、命令记录。 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 无 HTTP/API 接口变更。
- 子进程接口新增约定：`--source <path> --emit proto`，stdout 为 `AnalysisResult` proto bytes。

### 5.2 数据结构变更

- 不修改 `analysis.proto`。
- Node worker 在 runtime 读取同一份 `analysis.proto`。

### 5.3 配置变更

- 新增环境变量 `CS_TYPESCRIPT_ENGINE`，默认 `false`。
- compose 的 TS runtime 设置 `LANGUAGE=typescript` 和 `CS_TYPESCRIPT_ENGINE=true`。

## 6. 兼容性影响

- 向后兼容: 既有 Go/Java/Rust/C/C++/Python analyzer 路由不变。
- 前端兼容: 无前端变更。
- 数据兼容: 图谱仍写入同一 IR/Neo4j writer。
- 部署兼容: 新增 service，不替换既有 service。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 大型 TS monorepo 分析耗时高 | worker job 超时或内存升高 | Go shim 30m timeout，Node 跳过常见生成/依赖目录 | job duration、worker memory、stderr diagnostics |
| 依赖缺失导致 TypeChecker 部分 unresolved | CALLS 覆盖不完整 | 对本地 declaration 可靠产边，外部 unresolved 不强行伪造 CALLS | edge type count、diagnostics |
| proto 编码字段错误 | Go worker 反序列化失败 | Go shim 单测 + fixture e2e 解码 | unmarshal error |
| Docker alpine 静态 Go binary 问题 | runtime 启动失败 | cgo 静态链接构建 worker，避免 Alpine runtime 缺 glibc | container smoke |

## 8. 回滚方案

### 8.1 回滚条件

- TS worker 镜像无法稳定构建或启动。
- TypeScript/JavaScript job 大量失败。
- Node worker 产出 IR 被 writer 系统性拒绝。

### 8.2 回滚步骤

1. 停止或移除 `worker-ts-runtime` service。
2. 设置 `CS_TYPESCRIPT_ENGINE=false`。
3. 不投递 `language=typescript/javascript` job，或等待后续 fallback analyzer。

### 8.3 回滚影响

- TS/JS analysis job 回到 unsupported 状态；不会影响既有语言 worker。

## 9. 验证方案

- `go test ./pkg/analyzer/typescript/...`
- `go test ./pkg/analyzer ./pkg/worker ./internal/config`
- `cd deployments/docker/worker-ts && npm test`
- 小 TS fixture：`function foo(){bar()} function bar(){}`，通过 Node worker 产 proto，再用 Go 解码验证至少 2 nodes 和 1 `CALLS` edge。
- `docker build -f deployments/docker/worker-ts/Dockerfile -t code-scalpel-worker-ts:latest .`
- `docker compose -f deployments/docker-compose.yml config --quiet`

## 10. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Step 6 TypeScript Compiler API worker。
- 需补充事项: 若 npm/Docker 网络受限，需在 04 记录失败原因和替代验证。
