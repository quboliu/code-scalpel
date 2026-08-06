# 01 需求分析（S 级，简化）

- **task-id**：202607051158-adr-hygiene-backfill
- **来源**：2026-07-05 全项目架构深度评审（工作区根 `架构深度评审与升级路线-20260705.md`）红线/债务清单 **D13**、一步到位项 **A10**。
- **背景**：ADR-0006（Java 引擎选型 = Eclipse JDT）与 ADR-0007（Rust 引擎选型 = rust-analyzer）状态仍为 accepted，但 v1.3 起生产默认引擎已分别切换为 SootUp（compose `worker-java-runtime`，`worker-java-soot/Dockerfile`）与 Joern rust2cpg（compose `worker-rust-runtime`，`worker-joern/Dockerfile`），LSP 路线仅作回退开关保留。切换发生在拆仓（2026-06-25）前的原单体仓库，未立新 ADR 也未回填旧 ADR——决策记录与运行事实脱节。
- **目标**：
  1. ADR-0006 / 0007 状态回填为 `superseded`，附「后记」注明取代事实源（compose 服务、代码路径、回退开关、早期对比任务）；
  2. 在 `agentic/conventions/domain.md` 立回填纪律：部署事实变更必须同任务回填对应 ADR。
- **非目标**：不为 v1.3 切换补写完整新 ADR（切换理由散落在拆仓前的任务文档中，成本收益不成比例；后记中已链事实源与 spike 证据）。
- **影响范围**：纯文档，3 个文件；无代码、无部署变更。
- **验收**：两份 ADR 头部状态为 superseded 且后记事实可溯（compose 行、pkg/analyzer 路径、回退 env 开关均真实存在）；domain.md 新增纪律条目。
