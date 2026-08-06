# 03 方案设计 — v1.4 #3 Framework-aware route synthesizer

## 文档信息

- Task ID: 202605280225-v14-3-route-synthesizer
- 需求标题: Phase 1 Python FastAPI 路由合成
- 日期: 2026-05-28
- 负责人: Codex

## 1. 设计目标

- 识别 Python FastAPI `@app.get("/x")`、`@router.post("/x")` 等 decorator route。
- 提取 HTTP method 和第一个字符串 path 实参。
- 将 handler 所在 file 到 handler 函数的 `REFERENCES` 边写入 IR，并在 properties 里带 route 元信息。
- 不改 Go shim、Dockerfile、proto、其他语言 worker。
- 用真实 FastAPI 示例源码、真实 `pysrc2cpg`、真实 `cpg-to-ir.sc` 输出做验证。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 复用 `REFERENCES`，在 edge properties 写 `route_method` / `route_path` / `cpg_inferred=fastapi.route`，source 为 File，target 为 handler | 不改 proto，影响面小；`File -> Function/Method` 已在 allowlist 中；能通过 properties 查询 route | route 语义依赖 properties，不如专用 enum 直观 | 是 |
| B | 新增 `HANDLES_ROUTE` 或类似 edge enum | 语义最清晰 | 需要改 proto、Go、前端和潜在存储逻辑，超出 Phase 1 | 否 |
| C | 新增虚拟 route node，再连 route node 到 handler | 查询表达力更强，可承载更多 route 属性 | 当前脚本只从 CPG 节点生成 IR node，新增虚拟节点需要定义 ID、location、node type 语义，改动更大 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 在 `cpg-to-ir.sc` 中新增 FastAPI route synthesis helper。
- 先通过真实 CPG dump 确认 `pysrc2cpg` 的 decorator 结构，再按实际节点 / AST 关系实现。
- route 边形态:

```text
File --REFERENCES {cpg_inferred=fastapi.route, route_method=GET, route_path=/items/{item_id}} --> handler Function/Method
```

- handler 函数节点同时补充 `fastapi_route_methods` 和 `fastapi_route_paths` properties，便于只看节点时也能发现 route 元信息。
- 多个 route 指向同一个 handler 时，dedup 必须保留不同 `route_method` / `route_path` 的边。

### 3.2 选择理由

- `analysis.proto` 当前没有 route 专用 edge enum，Phase 1 应避免引入跨 Go / 前端 / 存储的大改。
- `REFERENCES` 的现有语义可表达“文件中声明的 route 引用了 handler”，且 source / target allowlist 已覆盖 `File -> Function/Method`。
- properties 足以让验证脚本和后续图谱查询按 `route_path` 找到 handler。

## 4. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` | 新增 FastAPI route decorator 识别与 route edge 输出 |
| 接口 | 无 | 不改 proto / API |
| 配置 | 无 | 只读 `install.env` 做本地验证 |
| 部署 | 无 | 本任务不做 Docker 镜像重建和部署验证 |
| 文档 | `02-current-state.md`、`03-design.md`、`04-verification.md`、`05-delivery.md`、`commands.md` | 补完整工作流与验证证据 |

## 5. 接口 / 数据结构 / 配置变更

### 5.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 仅增加现有 IR edge properties，不破坏旧消费者。

### 5.2 数据结构变更

- 不改 proto。
- 新增边属性:
  - `cpg_inferred=fastapi.route`
  - `route_method=<GET|POST|PUT|DELETE|PATCH|OPTIONS|HEAD>`
  - `route_path=<path>`
  - `cpg_call_node=<decorator CALL IR id>`
- 新增 handler 节点属性:
  - `fastapi_route_methods=<comma-separated methods>`
  - `fastapi_route_paths=<comma-separated paths>`

### 5.3 配置变更

- 无。

## 6. 兼容性影响

- 向后兼容: 是，edge type 仍是既有 `REFERENCES`。
- 前端兼容: 是，旧前端最多忽略新增 properties。
- 数据兼容: 是，proto schema 不变。
- 部署兼容: 是，本任务不改部署脚本和镜像定义。

## 7. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| decorator CPG 表示与预期不同 | route 无法识别或误识别 | 先 dump 真实 CPG，再实现 | 验证脚本 route dump |
| dedup 吞掉同 handler 多 route | 漏 route | route edge dedup 纳入 properties | 真实 fixture route 数量 |
| 泛化过宽识别普通 `.get()` decorator | 误报 route | 只处理 decorator 位置上的 call，并要求第一个实参是 URL path 字符串 | route dump 人工核对 |
| 本地 Joern 路径来自旧主仓库 | 验证脚本找不到二进制 | source `install.env` 并使用其中绝对路径 | `pysrc2cpg` / `joern` 命令输出 |

## 8. 回滚方案

### 8.1 回滚条件

- FastAPI route 边产生误报或漏报，且无法在 Phase 1 内通过真实 CPG 证据修正。
- `cpg-to-ir.sc` 影响既有 IR 输出，导致原 benchmark 验证失败。

### 8.2 回滚步骤

1. 还原 `cpg-to-ir.sc` 中 FastAPI route synthesis 相关改动。
2. 保留验证文档中的失败证据和阻塞说明。
3. 将 Phase 1 重新拆分为 “CPG 表示适配” 与 “route edge 输出” 两步。

### 8.3 回滚影响

- 回滚后不会输出 FastAPI route edge。
- 既有 CPG to IR 行为恢复到本任务前状态。

## 9. 验证方案

### 9.1 构建验证

- 不做 Docker 构建。
- 运行本地 `joern --script cpg-to-ir.sc`，确认 Scala 脚本可编译执行。

### 9.2 测试验证

- 使用真实 FastAPI 源码 fixture 运行:
  - `pysrc2cpg <fixture> --output /tmp/fa-cpg.bin`
  - `joern --script cpg-to-ir.sc --param cpgPath=/tmp/fa-cpg.bin --param outPath=/tmp/fa-ir.bin --param language=python`
  - Go `proto.Unmarshal` 读取 `/tmp/fa-ir.bin`，筛选含 `route_path` 的 edge。

### 9.3 冒烟验证

- 核对真实 fixture 中预期 route 数量与 IR 中 route edge 数量一致。
- 核对 `route_path -> handler` dump 与源码 decorator 一致。

### 9.4 监控观察点

- `route_path` edge 数量。
- handler target 名称。
- `edge_type.REFERENCES` 增量。

## 10. 设计结论

- 是否可实施: 可实施。
- 实施边界: 仅 Python FastAPI decorator route，不覆盖 Spring / Express / Django。
- 需补充事项: Docker 镜像重建和部署级验证由后续 Claude 在主仓库执行，本任务不处理。
