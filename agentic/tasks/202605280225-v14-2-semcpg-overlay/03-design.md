# 03 方案设计

## 文档信息

- Task ID: 202605280225-v14-2-semcpg-overlay
- 日期: 2026-05-28
- 负责人: Codex

## 1. 候选方案

### 方案 A: 只运行高层 SemanticOverlay

brief 提到可能存在 `SemanticOverlay.applyOverlays(loadedCpg)` 之类入口。实际本地 Joern v4.0.548 jar 中没有找到可调用的高层执行入口，`io.shiftleft.semanticcpg.Overlays` 只负责 overlay 名称记录。因此本方案不可直接落地。

### 方案 B: 直接运行可用 pass

在 `importCpg` 后按本地 API 调用具体 pass:

- `TypeRefPass`
- `TypeHierarchyPass`
- `AliasLinkerPass`
- `FieldAccessLinkerPass`
- `StaticCallLinker`
- `DynamicCallLinker`
- `NaiveCallLinker`
- `ReachingDefPass`

每个 pass 独立 `try/catch`，成功或失败都写 stderr，避免某个 frontend 不支持时阻断 IR 输出。

优点: API 已由本地 jar 验证，可热改脚本，不改 Dockerfile/Go shim。缺点: pass 组合不等同于完整 frontend pipeline，部分语言可能仍缺少 imports/inheritance 信息。

### 方案 C: 只扩展 property fallback，不跑 overlay

可以补 `WRITES`、`DECLARES` 等 fallback，但无法满足“在 importCpg 后跑 Joern 内置 SemanticCpg overlay passes”的核心要求。

## 2. 最终方案

采用方案 B，并补齐对 overlay 产物的 IR 消费:

1. 增加 Joern pass imports。
2. 在 `loadedCpg` 创建后调用 `applySemanticOverlayPasses(loadedCpg)`。
3. 在 graph snapshot 前完成 pass 执行，确保 `graphNodes` / `graphEdges` 读取的是扩边后的 CPG。
4. 更新 `REACHING_DEF` handler，同时派生:
   - `READS`: enclosing callable/basic block 读取变量/字段/常量。
   - `WRITES`: reaching definition 的 source 所在 callable/basic block 写入变量/字段/参数绑定。
5. 增加 `filename` fallback 的 `DECLARES`: 用 File 节点的 `name` / `qualifiedName` / `filePath` 建索引，对带 `filename` 的顶层声明节点补 `File -> entity`。
6. 消费 call linker 后更稳定的 `CALL.methodFullName`，派生 proto 已有的操作语义:
   - 构造调用 `new` / `<init>` → `INSTANTIATES`
   - `spawn` → `LAUNCHES`
   - `send` → `SENDS_TO`
   - `recv` / `receive` → `RECEIVES_FROM`
7. 保留现有 dedup、`Mapping.edgeAllowed` 和 strict source 规则，不扩大到无 schema 约束的边。

## 3. 变更点

- 文件: `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`
  - 新增 imports: `TypeRefPass`、call linker、`ReachingDefPass`、`DefaultSemantics`。
  - 新增 `TypeHierarchyPass`、`AliasLinkerPass`、`FieldAccessLinkerPass` 的 pass 调用。
  - 新增 `runSemanticOverlayPass`，隔离每个 pass 的执行与错误输出。
  - 修改 `REACHING_DEF` 分支，补 `WRITES`。
  - 新增 file declaration fallback 索引与派生逻辑。
  - 新增 `INSTANTIATES` / `SENDS_TO` / `RECEIVES_FROM` / `LAUNCHES` 映射。
- 文件: `agentic/tasks/202605280225-v14-2-semcpg-overlay/*`
  - 补齐任务文档与命令记录。

## 4. 接口与数据结构

不修改 proto，不新增公共 API。`IrEnum` 补齐 proto 已有 enum 值的本地常量和名称映射，包括 `ALIASES`、`INSTANTIATES`、`SENDS_TO`、`RECEIVES_FROM`、`LAUNCHES`；输出仍是既有 `analysis.proto` 中的 enum number。

## 5. 兼容性与回滚

兼容性:

- pass 失败时只打印 warning，继续按 raw CPG + property fallback 输出。
- 已有 dedup 继续防止重复边放大。
- 不改变命令行参数与输出 proto 格式。

回滚:

- 回退 `cpg-to-ir.sc` 中本任务新增 imports、overlay 调用和 fallback 逻辑即可。
- 任务文档保留作为实验记录，不影响运行路径。

## 6. 验证方案

优先验证:

```bash
cd agentic/tasks/202605270615-w1-joern-benchmark
./cpg-to-ir-test.sh /tmp/tokio-ir-v14-2.bin
```

对比:

- B3 baseline: tokio `edge_types=10`
- 本轮目标: tokio `edge_types >= 14`
- Go `proto.Unmarshal` verifier 通过
- `nodes` 与 `CONTAINS` 不出现大幅下降

扩展验证:

- 如本地可用 C/C++/Python cached CPG，使用同一脚本或 Joern CLI 直接运行 `cpg-to-ir.sc` 并记录 edge type 计数。
- 若当前 worktree 缺少 cached CPG，只记录实际可运行范围与阻塞路径，不虚报四语言通过。
