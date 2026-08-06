# 05 交付总结与闭环（S 级，简化）

- **task-id**：202607051158-adr-hygiene-backfill
- **变更内容**：
  1. `docs/adr/0006-java-engine-selection.md`：状态 accepted → **superseded**，新增「后记（2026-07-05 回填）」——记录 v1.3 Step 3 生产默认 Java 引擎切换为 SootUp 的事实源（compose `worker-java-runtime` / `deployments/docker/worker-java-soot/Dockerfile` / `pkg/analyzer/javasoot`），JDT/LSP 路线保留为回退（`CS_JAVA_ENGINE_SOOT=false` + `CS_JAVA_ENGINE=true`），并链早期对比证据 `agentic/tasks/202605270615-w1-sootup-poc/`。
  2. `docs/adr/0007-rust-engine-selection.md`：状态 accepted → **superseded**，新增同构后记——v1.3 Step 5 默认 Rust 引擎切换为 Joern v4 rust2cpg（compose `worker-rust-runtime` / `worker-joern/Dockerfile` / `pkg/analyzer/joern`），rust-analyzer 路线保留为回退（`CS_RUST_ENGINE=true` + `CS_JOERN_ENGINE=false`），链 `agentic/tasks/202605270615-w1-joern-benchmark/`。
  3. `agentic/conventions/domain.md`：新增「部署事实变更必须回填 ADR」纪律条目——同任务内回填 superseded + 后记事实源，禁止只改部署代码让 ADR 停在旧决策。
- **关键决策**：不补写 v1.3 切换的完整新 ADR（理由见 01 非目标）；后记保留原 ADR 评估矩阵的参考价值声明（回退路线仍在维护）。
- **验证**：事实源均在编辑前直接核对——compose `worker-java-runtime`（:327 起注释「v1.3 Step 3：默认走 SootUp」）与 `worker-rust-runtime`（:385 起注释「v1.3 Step 5：默认走 Joern v4 rust2cpg」）、`pkg/analyzer/{javasoot,javajdt,joern,rustanalyzer}` 目录存在、两个 spike 任务目录存在；`git log -S` 确认切换随拆仓初始化 commit（0543925）带入、本仓库无独立切换 commit。
- **闭环结论**：已闭环。架构评审 D13 项清账；A10（一步到位项）完成。
