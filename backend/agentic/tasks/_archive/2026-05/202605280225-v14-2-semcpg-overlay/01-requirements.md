# 01 需求分析

## 文档信息

- Task ID: 202605280225-v14-2-semcpg-overlay
- 需求标题: v1.4 #2 Joern SemanticCpg overlay 二次扩边
- 日期: 2026-05-28
- 负责人: Codex

## 1. 背景

Phase B3 已把 Joern `cpg-to-ir.sc` 从只消费 raw CPG edge，扩展到读取节点 properties，并让 tokio fixture 从 6 类 IR 边提升到 10 类。当前弱项仍集中在 Joern rust/c/cpp/python frontend 缺少或没有显式暴露的语义边，包括 `READS`、`WRITES`、更稳定的 `CALLS`、`IMPORTS`、`DECLARES` 以及继承/实现关系。

Joern v4.0.548 本地安装中包含 `io.joern.x2cpg` 与 `io.joern.dataflowengineoss` passes，可在 `importCpg` 后对已加载 CPG 追加语义 overlay，再由现有 IR 转换逻辑消费新增 edge 与 properties。

## 2. 目标与非目标

目标:

- 修改 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`，在 `importCpg` 后、遍历节点和边前运行 Joern 内置 SemanticCpg 相关 passes。
- 重点消费 `TypeRefPass`、call linker、`ReachingDefPass` 等 overlay 产物，提升 Joern 输出的 IR edge type 覆盖。
- 强目标: rust/c/cpp/python 四类 Joern 输出语言每类达到不少于 14 类 IR 边；本轮必须用 tokio cached CPG 跑 `cpg-to-ir-test.sh` 对比前后 edge type 计数。
- 保持 Java / TS 路径不变，不改 worker-joern Dockerfile 与 Go shim。
- 完成 01-05 与 `commands.md`，不执行 git commit。

非目标:

- 不升级 Joern 版本。
- 不重构 IR proto 或新增公共接口。
- 不改变 Java SootUp、TS、Go 等非 Joern 分析路径。
- 不把仓库根 `skills/` 当作 dev-time skill 指令来源。

## 3. 输入输出

输入:

- `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`
- W1 benchmark 的 Joern v4.0.548 本地安装与 cached CPG
- Phase B3 交付记录和 mapping 文档

输出:

- 更新后的 `cpg-to-ir.sc`
- 本任务 01-05 文档与命令记录
- tokio 验证输出文件，预期写到 `/tmp/tokio-ir-v14-2*.bin`

## 4. 影响范围

- 直接影响 Joern CPG 到 IR 的开发验证脚本。
- 下游影响 worker-joern 后续集成时可复用的 IR 边类型覆盖率。
- 不影响运行时 API、数据库结构、生产配置和部署脚本。

## 5. 约束与风险

- 当前 worktree 中 `agentic/tasks/202605270615-w1-joern-benchmark/joern-install/` 与 `work/` 未随仓库检出，需复用 sibling worktree 的 Joern 安装或由脚本重建。
- brief 中称 `cpg-to-ir.sc` 为 670 行，但当前实际为 832 行，说明 B3 后已有额外变更，实施需以当前文件为准。
- Joern pass API 不是稳定公共 CLI，需以本地 jar 的 `javap`/class 列表为准。
- overlay pass 可能对部分 frontend 抛错或无新增产物，脚本需对单个 pass 做隔离，避免一个 pass 失败导致整个转换失败。

## 6. 验收标准

- `cpg-to-ir.sc` 在 `importCpg` 后、图遍历前运行 Joern overlay passes。
- tokio fixture 的 `cpg-to-ir-test.sh` 验证能完成 Go `proto.Unmarshal`。
- tokio 新输出 `edge_types >= 14`，且节点数和主要结构边不出现大幅下降。
- 若本地缺少 C/C++/Python cached CPG，需在验证文档中明确说明阻塞点与已覆盖范围。
