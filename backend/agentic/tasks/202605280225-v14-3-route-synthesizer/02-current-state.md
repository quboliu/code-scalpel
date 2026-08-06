# 02 现状分析 — v1.4 #3 Framework-aware route synthesizer

## 文档信息

- Task ID: 202605280225-v14-3-route-synthesizer
- 需求标题: Phase 1 Python FastAPI 路由合成
- 日期: 2026-05-28
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`
- 本地 Joern: `agentic/tasks/202605270615-w1-joern-benchmark/metrics/install.env` 指向已安装的 `JOERN_DIR`
- 验证参考: `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir-test.sh`
- proto: `proto/ir/v1/analysis.proto`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | Joern CPG 转项目 IR 的 Scala 脚本 | 是 |
| `proto/ir/v1/analysis.proto` | IR 节点与边类型定义 | 否 |
| `agentic/tasks/202605280225-v14-3-route-synthesizer/fixtures/fastapi-docs-src/` | 真实 FastAPI 示例源码 fixture | 是 |
| `agentic/tasks/202605280225-v14-3-route-synthesizer/04-verification.md` | 记录真实 Joern 验证证据 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
真实 Python FastAPI 源码
  -> pysrc2cpg 生成 CPG
  -> cpg-to-ir.sc 遍历 CPG 节点与边
  -> 写出 proto AnalysisResult
  -> Go proto.Unmarshal 验证 route_path -> handler 边
```

### 2.2 关键调用说明

- `cpg-to-ir.sc` 目前先跑 Joern semantic overlay，再通过反射读取 graph nodes / edges。
- CPG 节点按 `Mapping.nodeType` 映射到项目 IR node type。
- CPG 原始边和脚本推断边统一进入 `edgeBuffer`，通过 `addEdge` 做 allowlist 检查。
- 最后通过 `(sourceId, targetId, edgeType)` 去重后编码为 `AnalysisResult`。

## 3. 当前实现机制

### 3.1 功能行为

- 已支持基础结构边：`CONTAINS`、`DECLARES`、`DEFINES`。
- 已支持调用、导入、继承、类型、读写、异步 / 通道类推断边。
- 已有 `callOperationNames`、`shortName`、`normalizedSymbol` 等 helper，可复用做 decorator call name 解析。

### 3.2 关键逻辑

- `CALL` 节点当前主要用于普通调用、constructor、spawn/send/recv 推断。
- Python decorator 在 pysrc2cpg 中如何挂到被装饰函数，必须先由真实 CPG dump 确认，不能按语法形态猜测。
- `REFERENCES` 的 allowlist 已允许 `File -> Function/Method`，适合承载 route 声明到 handler 的轻量关系。

### 3.3 已有保护/约束

- `addEdge` 会检查 source / target IR node type 是否符合 `Mapping.edgeAllowed`。
- dedup 目前只按 `(sourceId, targetId, edgeType)` 去重，不包含 properties。
- 本任务不得运行任何 Docker 或 Docker Compose 命令。
- 本任务不得提交 Git commit。

## 4. 已知问题

- 现有脚本不会识别 FastAPI `@app.get(...)` / `@router.post(...)` 等 decorator route。
- 现有 dedup 会把同一个 file 到同一个 handler 的多条同类型 `REFERENCES` 合并，若同一 handler 有多个 route，需要 route 边参与去重。
- 当前 worktree 内没有 Joern 二进制，`install.env` 的 `JAVA_HOME` / `JOERN_DIR` 指向同级主仓库中已安装的本地 Joern，可直接使用。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Joern worker benchmark 脚本：`cpg-to-ir.sc`
- FastAPI fixture：真实 `docs_src` 示例源码
- Go proto 验证：读取输出 IR 并 dump `route_path -> handler`

### 5.2 相关接口

- 不改 API。
- 不改 proto enum。
- route 信息放在 edge properties：`route_method`、`route_path`、`cpg_inferred`。

### 5.3 相关配置

- 使用 `metrics/install.env` 中的 `JAVA_HOME` 和 `JOERN_DIR`。
- 不新增生产配置。

### 5.4 相关表结构 / 存储结构

- 不改数据库。
- 不改 proto schema，仅复用现有 `Edge.properties`。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖 `pysrc2cpg` 对 Python decorator 的 CPG 表示。
- 依赖现有 IR proto Go package 可用于验证。

### 6.2 下游影响

- 图谱消费端可通过 `REFERENCES` edge properties 查询 `route_path` / `route_method`。
- 因不新增 enum，下游旧逻辑不会因未知 edge type 失败。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，缺少 FastAPI route decorator 到 handler 的显式边。
- 主要缺口: 需要真实确认 decorator CPG 结构，并新增 route synthesis 推断逻辑。
- 后续设计重点: 保持 proto 不变、边类型复用 `REFERENCES`、真实 fixture 验证 route 数量和 handler 对应关系。
