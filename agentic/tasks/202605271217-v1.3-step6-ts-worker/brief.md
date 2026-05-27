# Step 6: TypeScript Compiler API worker（Node.js）

> 写一个 Node.js worker，用 typescript 包提供的 Compiler API 做 TS/JS 静态分析。
> 通过 Go shim subprocess 调度，emit ADR-0004 IR proto bytes。

---

## 0. Why

v1.3 决策：TypeScript / JavaScript 用 TS Compiler API（官方 Apache-2.0）做静态分析，比 tree-sitter 多了完整 type checker，比 Joern 的 jssrc2cpg 边类型覆盖更广。

目前仓库没有 TS analyzer，也没有 LanguageTypescript 常量。Step 6 是首次引入。

---

## 1. 架构（同 Step 3/5 一致）

```
worker (Go binary)
  └─ pkg/analyzer/router.go  (Resolve 选 analyzer)
       └─ pkg/analyzer/typescript/  (新增)
            └─ exec.Command("node", "/opt/worker-ts/index.js",
                            "--source", <path>, "--emit", "proto")
                 ↓ stdout: AnalysisResult proto bytes
                 ↓ stderr: TS 日志
            └─ proto.Unmarshal(stdout) → *irv1.AnalysisResult
```

---

## 2. 落地文件清单

### 新增 Go 端

1. `pkg/analyzer/typescript/analyzer.go`
   - 参考 `pkg/analyzer/javasoot/analyzer.go` 同接口
   - fork `node /opt/worker-ts/index.js --source <path> --emit proto`
   - 超时 30 分钟
   - 配置 `TypeScriptConfig{ NodeCmd, ScriptPath }`，默认 node=node / ScriptPath=/opt/worker-ts/index.js
   - 注册 analyzer key `typescript-tsc`

2. `pkg/analyzer/typescript/analyzer_test.go`
   - 单测 mock subprocess

3. `pkg/analyzer/analyzer.go` 加 `LanguageTypescript = "typescript"` + `LanguageJavascript = "javascript"`，更新 `SupportedLanguages()`

4. `pkg/analyzer/router.go`：
   - EngineFlags 加 `TypescriptEngine bool`
   - Resolve：lang=typescript|javascript 且 TypescriptEngine=true → 返回 typescript-tsc

5. `internal/config/config.go`：
   - Worker.TypescriptEngine 字段 + env `CS_TYPESCRIPT_ENGINE`

6. `cmd/worker/main.go`：
   - import + register typescript analyzer
   - 传 cfg.Worker.TypescriptEngine 到 EngineFlags

### 新增 Node 端

7. `deployments/docker/worker-ts/index.ts`
   - 入口 `main(sourceDir, emitMode)`
   - 用 `ts.createProgram()` 建 program
   - 用 `ts.TypeChecker` 解析 types
   - 遍历 AST emit ADR-0004 节点和边：
     - PACKAGE / FILE (NODE_TYPE_PACKAGE / NODE_TYPE_FILE)
     - CLASS / INTERFACE / ENUM (CLASS / INTERFACE / ENUM)
     - 函数声明 / 方法 (FUNCTION / METHOD)
     - 字段 / 参数 (FIELD / PARAMETER)
   - 自建 callgraph：
     - 每个 `CallExpression` 用 `checker.getResolvedSignature()` 解析 callee declaration
     - emit CALLS 边
   - 边类型：CONTAINS / DEFINES / CALLS / IMPORTS / EXTENDS / IMPLEMENTS / ACCEPTS / RETURNS / REFERENCES
   - 输出 proto bytes 到 stdout（用 `protobufjs` 或 `google-protobuf` npm 包）

8. `deployments/docker/worker-ts/package.json`
   - dependencies: typescript ^5, protobufjs（或 google-protobuf）

9. `deployments/docker/worker-ts/tsconfig.json`
   - target ES2022, module commonjs, strict

10. `deployments/docker/worker-ts/Dockerfile`
    - Stage 1 (ts-builder)：node:22-alpine 跑 `npm ci && tsc`，输出 dist/index.js
    - Stage 2 (go-builder)：golang:1.25.5-bookworm 编 worker binary
    - Stage 3 (runtime)：node:22-alpine 跑 worker，dist/ 拷到 /opt/worker-ts/
      - 注意 alpine 没有 glibc；worker binary 需要 `CGO_ENABLED=0` 静态编译
    - CMD `["worker"]`

11. `deployments/docker/worker-ts/.dockerignore`

### docker-compose

12. `deployments/docker-compose.yml` 新加 `worker-ts-runtime` service：
    - 类似 worker-rust-runtime，env：
      - LANGUAGE=typescript
      - CS_TYPESCRIPT_ENGINE=true
    - 镜像 `code-scalpel-worker-ts:latest`
    - port mapping 9094:9091

### 任务文档

13. `agentic/tasks/202605271217-v1.3-step6-ts-worker/01-05` + commands.md

---

## 3. ADR-0004 边映射

TypeScript AST 上的天然映射：

| TS AST 节点/关系 | ADR-0004 EdgeType |
|---|---|
| SourceFile → ClassDeclaration / FunctionDeclaration | CONTAINS |
| ClassDeclaration → MethodDeclaration / PropertyDeclaration | DEFINES |
| CallExpression（已 type-resolve）| CALLS |
| ImportDeclaration → moduleSpecifier | IMPORTS |
| ClassDeclaration with extendsClause | EXTENDS |
| ClassDeclaration with implementsClause | IMPLEMENTS |
| Parameter → parameter.type | ACCEPTS |
| FunctionDeclaration → returnType | RETURNS |
| Identifier reference（非 declaration） | REFERENCES |
| PropertyAccessExpression with type checker | FIELD_OF_TYPE（field → field.type） |

第一阶段必产：CONTAINS / DEFINES / CALLS / IMPORTS / EXTENDS / IMPLEMENTS（6 类）

---

## 4. 验证标准（必跑）

1. **单测**：`go test ./pkg/analyzer/typescript/...` 全绿
2. **Node 端 unit**：`cd deployments/docker/worker-ts && npm test`（如有 vitest/jest）
3. **Docker 构建**：`docker build -f deployments/docker/worker-ts/Dockerfile -t code-scalpel-worker-ts:latest .` 成功
4. **镜像 self-test**：跑一个小 TS fixture（`function foo(){bar()} function bar(){}`），看 stdout proto 解码出来有 ≥ 2 节点 + ≥ 1 CALLS 边
5. **compose 配置**：`docker compose -f deployments/docker-compose.yml config --quiet`
6. **不**在 Step 6 跑大 fixture（vscode-mini 等）—— 留 Step 7 收工时

---

## 5. 关键约束

- **TS Compiler API 用 ts.createProgram / ts.TypeChecker**：不要用 tree-sitter（type info 丢失）
- **proto bytes 输出走 stdout 二进制**：注意不要被 console.log 污染（用 process.stdout.write）
- **strong-edge self-loop drop + OUT_DEGREE dedup 在 emit 阶段做**
- **commit message 中文**
- **文档新加坡中文**

---

## 6. 参考资料

| 资料 | 路径 |
|---|---|
| HANDOFF | `agentic/tasks/202605270615-v1.3-polyglot-workers/HANDOFF.md` |
| Step 3 shim 模板 | `pkg/analyzer/javasoot/analyzer.go` |
| Step 4 proto encoder 参考 | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`（handwritten proto3 encoder 思路） |
| 现 worker-java Dockerfile | `deployments/docker/worker-java/Dockerfile`（多 stage build 参考） |
| ADR 词表 | `docs/adr/0004-vocabulary-domain-range.yaml` |
| Proto | `proto/ir/v1/analysis.proto` |
| TypeScript Compiler API doc | https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API |

---

## 7. 实施完成后

1. 在 `agentic/tasks/202605271217-v1.3-step6-ts-worker/` 写 01-05 + commands.md
2. **不要 git commit** —— Claude 端统一 cp 落 main + commit
