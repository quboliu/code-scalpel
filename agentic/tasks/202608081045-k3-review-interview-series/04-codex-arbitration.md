# Codex 审稿意见仲裁

> task-id: `202608081045-k3-review-interview-series`
>
> 仲裁对象：K3 `k3-review-report.md` 的 F-001～F-009，以及报告正文提出但未编号的强化项。F-009 是 Codex 先从源码发现、再要求 K3 在同一审稿 session 补记的漏检项。

## 1. 总结

K3 报告的核心判断成立：本系列没有发现 High 级问题，主体不需要重写。9 项 finding 的最终裁决为：

- 接受：F-003、F-004、F-005、F-006、F-009；
- 部分接受：F-001、F-002、F-008；
- 拒绝：F-007；
- 额外接受：fingerprint Skip 终态跳步、JWT secret 轮换追问。

说明：F-003 为完全接受；F-001/F-002/F-008 方向成立，但 K3 的修改范围或定性需要收窄。

## 2. 逐项裁决

| Finding | 裁决 | Codex 证据与处理 |
|---|---|---|
| F-001 演进排序口径 | 部分接受 | `UpdateStatus`/`Heartbeat` 无 fencing 条件成立。D04 §14 是“容量收益顺序”，Q5/D11 是“正确性风险顺序”，并非架构矛盾，但未明确视角。补充“correctness gate 先行”声明，并统一 D01/D08 的容量步骤。 |
| F-002 协同/渲染链路跳步 | 部分接受 | 链路真实存在：Hocuspocus 有短期 JWT、Yjs WebSocket、3s/64KiB debounce、internal-token webhook、PG snapshot/revision；PlantUML/D2 有认证 proxy、30s/8MiB 边界，Mermaid renderer 位于 internal network。无需新增专章，在 D01 架构图后补边界卡片和锚点即可。 |
| F-003 演进缺触发/验证信号 | 接受 | D01/D05/D07 的方向正确，但可执行性弱于 D08。补充现有指标与待补指标，明确不虚构统一阈值，由 SLO 和基线决定。 |
| F-004 sandbox “默认 15m” | 接受 | `config.go` 代码默认 5m，正式 compose 覆盖 15m。改为“双层配置”准确口径。 |
| F-005 242 路由来源 | 接受 | Codex 运行 `backend/scripts/check-openapi-drift.sh`，当前输出仍为 21 paths、floor 21、242 registered routes。为 D02/D10 加 2026-08-08 gate 来源。 |
| F-006 LaTeX 可移植性 | 接受 | `\[...\]` 在部分 Markdown renderer 不渲染；改成 text code block，并将变量解释改为反引号，保持公式可读。 |
| F-007 图片相对路径 | 拒绝 | `docs/assets/screenshots/readme-zh-CN/landing.png` 与 `codesets.png` 均存在，大小分别为 134,869 和 269,610 bytes；本系列明确在同一工作区交付，本地链接专项检查已通过。没有“独立打包”需求，不复制二进制资产。 |
| F-008 文字交叉引用 | 部分接受 | 把明确的“详见某篇”改为相对链接，并为 D08 的 SSE/Redis 综合段添加单一事实源链接；不把每次普通提及都做成链接，避免阅读噪声。 |
| F-009 fingerprint 节省范围 | 接受 | Codex 复核发现源码顺序是 source download → analyzer → IR validation → fingerprint → Skip/Full；原文称 Skip 能省 analyzer 是事实错误。文章已改成只节省图写、fingerprint 重写与后续派生成本，K3 同会话纠错报告也已承认漏检。 |

## 3. 额外强化项

### A-001 Fingerprint Skip 终态

接受。`AnalyzeWithFingerprint` 在 analyzer 与 IR 校验之后计算 source/IR fingerprints。Skip 分支更新 `last_seen_at`，把 `AnalysisRun` 标成 completed、graph_write completed、保存完成时间，再以 CAS 更新 project latest successful run；函数成功返回后外层 worker 把 Job 标成 success。文章目前只写“跳过图写”，缺少终态闭环的一句话。

证据：

- `backend/pkg/worker/fingerprint.go`；
- `backend/pkg/worker/incremental_executor.go:104-170`；
- `backend/pkg/worker/worker.go:1139` 及成功终态路径。

### A-002 JWT secret 轮换

接受为面试追问，不冒充已实现能力。当前配置校验 secret 强度，JWT 验证是单密钥；未发现 `kid`、双钥验证窗口或集中密钥版本。补充“泄漏/轮换怎么办”的回答：当前轮换会使旧 access token 失效，但 opaque refresh/session 可作为重新签发权威；生产演进应支持 key ID、双钥窗口、审计和紧急全局撤销。

### A-003 Neo4j 当前 query timeout 与 seccomp 细节

本轮不扩写。两点确实可继续追问，但 K3 没有形成足够完整的项目级事实链；现有文章已经把它们放在“治理建议/安全边界”而非当前能力。强行补数值反而违反证据纪律。

### A-004 Fingerprint “省 analyzer”表述

接受并修正。这是 Codex 在复核 K3 建议时独立发现、K3 第一轮没有列成 finding 的事实问题；经纠错已补记为 F-009。`AnalyzeWithFingerprint` 的顺序是 download source → analyzer → IR validation → compute file fingerprints → Skip/Full decision；因此 Skip 不能节省本轮 analyzer，只节省 graph write、fingerprint 重写和后续派生成本。原文“省下 analyzer／图写后半段”会在源码追问时答错。

证据：`backend/pkg/worker/incremental_executor.go:87-170`、`computeFingerprintsForIR`。

## 4. 回写范围

计划修改：D01、D02、D03、D04、D05、D07、D08、D09、D10，必要时同步 D11 的口径；不修改产品源码，不修改 K3 原始报告。

修改类型只有：事实精确化、边界补充、演进触发/验证信号、交叉链接和两个高价值追问。完成后复跑原有文档专项门禁。
