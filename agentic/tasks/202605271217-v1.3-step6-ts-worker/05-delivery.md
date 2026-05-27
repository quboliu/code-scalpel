# 05 交付总结

## 文档信息

- Task ID: 202605271217-v1.3-step6-ts-worker
- 需求标题: Step 6：TypeScript Compiler API worker（Node.js）
- 日期: 2026-05-27
- 负责人: Codex

## 1. 变更说明

本任务已新增 TypeScript / JavaScript Compiler API worker。Go 侧新增 `pkg/analyzer/typescript` shim，注册 analyzer key `typescript-tsc`，并加入 `LanguageTypescript`、`LanguageJavascript`、`CS_TYPESCRIPT_ENGINE` 和 router 逻辑。worker 启动阶段改为通过 `analyzer.Resolve` 获取 analyzer，使没有 baseline `typescript` analyzer 的 engine-only 路线也能启动。

Node 侧新增 `deployments/docker/worker-ts` 工程，使用 `ts.createProgram()` 和 `ts.TypeChecker` 生成 ADR-0004 IR，并通过 `protobufjs` 读取同源 `analysis.proto` 后把 protobuf bytes 写到 stdout。第一阶段已覆盖 `CONTAINS`、`DEFINES`、`CALLS`、`IMPORTS`、`EXTENDS`、`IMPLEMENTS`，并补充 `ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE` 的基础输出。docker-compose 新增 `worker-ts-runtime` service。

## 2. 已完成项

| 项目 | 状态 |
| --- | --- |
| Go shim `typescript-tsc` | 已完成 |
| TS/JS 语言常量和 SupportedLanguages | 已完成 |
| `CS_TYPESCRIPT_ENGINE` 配置 | 已完成 |
| Router / worker resolver 测试 | 已完成 |
| Node Compiler API worker | 已完成 |
| protobuf stdout binary 输出 | 已完成 |
| Dockerfile / compose service | 已完成 |
| 小 TS fixture CALLS e2e | 已完成 |
| 任务文档 01-05 + commands | 已完成 |

## 3. 验证结论

已执行并通过：

- `/usr/local/go/bin/go test ./...`
- `cd deployments/docker/worker-ts && npm test`
- `docker build -f deployments/docker/worker-ts/Dockerfile -t code-scalpel-worker-ts:latest .`
- 镜像内小 fixture e2e，解码结果 `nodes=4 edges=4 calls=1`
- `docker compose -f deployments/docker-compose.yml config --quiet`

## 4. 风险与后续

- 大型 TS monorepo 的性能和边覆盖尚未验证，按 brief 留给 Step 7。
- Dockerfile 未使用 `CGO_ENABLED=0`，因为当前 worker binary 仍包含 treesitter cgo 依赖；已改用 cgo 静态链接并完成 Alpine 镜像验证。
- `worker-ts-runtime` 按 brief 使用 host port `9094:9091`；现有 `generation-worker` 也暴露 host port `9094`，同时启动完整 stack 时可能需要后续统一端口规划。

## 5. 闭环结论

Step 6 已闭环。所有改动保留在 working tree，未执行 git commit，等待 Claude 端统一 cp 落 main + commit。
