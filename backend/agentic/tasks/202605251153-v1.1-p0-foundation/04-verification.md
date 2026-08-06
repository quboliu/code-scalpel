# 04-验证：v1.1 P0 设计阶段验证记录

> task-id：202605251153-v1.1-p0-foundation
>
> 本文档记录 **v1.1 P0 设计阶段**（6 个子任务并行交付）已执行的验证。
> 真正的 v1.1 ship 时还要按 03-design.md 三段式 gate 跑完整验收（MVP / P1 / Optional）。

---

## 6 个 worktree 落盘验证清单

### C1（feat/v1.1-p0.1-vocab-design）

- ✅ 4 份 ADR 落盘，总 1192 行
- ✅ 所有行数达标（0001 ≥300，0002 ≥200，0003 ≥150，0004 含 32 条 EdgeType 全覆盖）
- ✅ CFG 命名冲突 ADR 决议（方案 A 兼容映射）+ ADR-0002 防扩散保护

### C2（feat/v1.1-p0.2-incremental-design）

- ✅ ADR-0005 1116 行（含 6 处 SQL + 20 处 Go 代码）
- ✅ `v1.1_fingerprints.sql` migration 121 行（含回滚段）
- ✅ `incremental_design.md` 工程师接入指南 240 行（11 节）
- ✅ 吸收 codex 两轮 5 个 blocker（详见 ADR §2.1 表格）

### C3（feat/v1.1-p0.4b-perf-benchmark-design）

- ✅ 5 份文档落盘，总 2054 行（远超要求 ≥1000）
- ✅ 0002 含完整可跑 k6 脚本 demo
- ✅ 0004 含 Go bench binary 范式
- ✅ 0005 含 60 个 Prometheus 指标规范（13 个 v1.1 新增对接 P0/P1）

### X1（feat/v1.1-p0.1-vocab-impl）

- ✅ 5 文件落盘（4 新建 + 1 修改 writer.go）
- ✅ codex 自跑 verification：`go build ./...` 通过
- ✅ codex 自跑 verification：`go test ./pkg/graph/neo4j/...` 通过
- ✅ writer 修改 review 通过：每处 enum 用前都有 validation，nodeTypeToLabel 默认空（删 Unknown），setDefaultEdgeProps 自动标 provenance=static

### X2（feat/v1.1-p0.3-graph-first-prompt）

- ✅ 3 文件落盘（1 新 prompt + 2 修改 system_prompt + test）
- ⚠️ codex 初版有 `"embed" imported and not used` 编译错误
- ✅ **修复**：改为 `_ "embed"` blank import（Go 标准用法 with `//go:embed` directive on string variable）
- ✅ 修复后 `go build ./pkg/agent/...` 通过
- ✅ 修复后 `go test -run TestSystemPrompt ./pkg/agent/...` 通过

### X3（feat/v1.1-p0.4a-agent-eval-harness）

- ✅ 5 文件落盘，总 1035 行
- ✅ codex 自跑 verification：`bash run.sh --help` 通过
- ✅ codex 自跑 verification：`python3 compare.py --help` 通过
- ✅ codex 自跑 verification：smoke-test mock 模式跑通（生成 baseline / with-feature-x 两组 run + 成功比对）

---

## codex 评审纪录

**第一轮**（v1.1 指导书草稿）：
- 9 处技术硬伤 + 6 项优先级调整 + 6 个隐藏依赖
- 全部吸收，重写指导书

**第二轮**（吸收第一轮后的指导书）：
- 5 个 kickoff 前 blocker + 5 个二审问题
- 全部吸收，应用 multiple Edit
- 终批：`Approve with notes`

完整纪录见 `docs/research/v1.1-rd-guidance.md` 附录 E + 附录 F。

---

## 与 v1.0 兼容性验证

- proto enum 未改 → 现有 IR 数据不变
- Worker `executeJob` 用 feature flag `IncrementalEnabled` 灰度（v1.1 默认开，可一键关）
- Neo4j 词表 validation 是新增校验，不破坏现有写入路径（合法 enum 依旧通过）
- Agent system_prompt 新增段，旧 11 段不动

---

## 未跑的验证（v1.1 ship 时必须跑）

- ⏳ P0.1 历史 Neo4j 全量重跑（依赖各项目实际数据）
- ⏳ P0.2 端到端 Worker 增量基线 baseline 性能数据
- ⏳ P0.3 A/B benchmark（token 用量下降 ≥ 20%）
- ⏳ P0.4 完整 fixture 集合 + nightly CI 集成
- ⏳ 跨语言能力矩阵实际填写（依赖 Go / Java analyzer 实跑结果）

这些是 v1.1 实施 sprint（接下来 12-16 周）才能完成的验证。本 task 仅完成**设计阶段验证**。

---

## 三段式 gate 状态（v1.1 设计阶段）

| Gate | 设计阶段状态 | 实施阶段验证（v1.1 ship 时）|
|---|---|---|
| MVP gate | ✅ 设计完整可执行 | 实施完才能验 |
| P1 gate | ✅ 设计完整可执行 | 实施完才能验 |
| Optional gate | ⏳ 部分待定 | P2.1-P2.3 是否做需决定 |

所有 gate 的具体验收标准见 `docs/research/v1.1-rd-guidance.md` §13。
