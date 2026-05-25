# 现状分析

## 任务信息

- Task ID: 202605250246-repo-cleanup-stages-1-4
- 日期: 2026-05-25

## 1. 顶层目录盘点（按大小 + 是否 tracked）

| 项 | 大小 | 文件数 | 最近修改 | git tracked | 处置 |
| --- | --- | --- | --- | --- | --- |
| `web/` | 3.2G | 78382 | 2026-05-25 | ✓ (除 node_modules) | 保留 |
| `deployments/` | 1.5G | 434 | 2026-05-25 | ✓ (除 .data) | 保留 |
| `scripts/` | 207M | 13689 | 2026-05-25 | ✓ (除 perf/node_modules) | 保留 |
| `bin/` | 178M | 6 | 2026-05-22 | ✗ | **阶段 1 删** |
| `tasks/` | 45M | 2035 | 2026-05-25 | ✓ | 保留（阶段 5 归档另议） |
| `设计参照/` | 34M | 238 | 2026-05-13 | ✗ | **阶段 1 移出仓库** |
| `example/` | 30M | 9 | 2026-03-16 | ✓ | 保留 |
| `pkg/` | 2.6M | 281 | 2026-05-24 | ✓ | 保留 |
| `internal/` | 1.4M | 206 | 2026-05-24 | ✓ | 保留 |
| `docs/` | 896K | 46 | 2026-05-25 | ✓ | **阶段 4 重组** |
| `errors/` | 360K | 4 | 2026-05-18 | ✗ | **阶段 1 删** |
| `benchmarks/` | 172K | 22 | 2026-05-24 | ✓ | **阶段 3 合并** |
| `cmd/` | 108K | 7 | 2026-05-24 | ✓ | 保留 |
| `tests/` | 96K | 11 | 2026-03-30 | ✓ | 保留 |
| `perf-reports/` | 72K | 7 | 2026-05-17 | ✓ | **阶段 3 合并** |
| `skills/` | 64K | 7 | 2026-05-18 | ✓ | 保留 |
| `proto/` | 52K | 3 | 2026-03-16 | ✓ | 保留 |
| `verification_docs/` | 20K | 2 | 2026-02-21 | ✓ | **阶段 2 归档** |
| `node_modules/` | 20K | 1 | 2026-05-24 | ✗ | **阶段 1 删** |
| `bugs/` | 8K | 1 | 2026-02-21 | ✓ | **阶段 2 归档** |

## 2. 顶层文件盘点

| 文件 | 大小 | 最近修改 | tracked | 处置 |
| --- | --- | --- | --- | --- |
| `README.md` | 8K | 2026-05-25 | ✓ | 保留 |
| `CLAUDE.md` | 18K | 2026-05-24 | ✓ | 保留 |
| `AGENTS.md` | 18K | 2026-05-24 | ✓ | 保留 |
| `GIT-WORKFLOW.md` | 37K | 2026-05-24 | ✓ | 保留（活跃文档） |
| `THIRD_PARTY_NOTICES.md` | 7K | 2026-05-18 | ✓ | 保留（合规） |
| `IMPLEMENTATION_PLAN.md` | 13K | 2026-02-21 | ✓ | **阶段 2 归档** |
| `REFACTORING_PLAN.md` | 87K | 2026-02-21 | ✓ | **阶段 2 归档** |
| `TASK.md` | 5K | 2026-02-21 | ✓ | **阶段 2 归档** |
| `test_agent_api.sh` | 9K | 2026-04-02 | ✓ | **阶段 2 移到 scripts/legacy/** |
| `go.mod` / `go.sum` / `Makefile` / `.*` | - | - | ✓ | 保留 |
| `cli` / `server` / `worker` (ELF) | - | - | ✗ | **阶段 1 删** |

## 3. docs/ 内部状态

### 3.1 命名风格不一致

| 文件 | 风格 |
| --- | --- |
| `PROJECT_OVERVIEW.md` | UPPER_SNAKE |
| `INTERVIEW_QA.md` | UPPER_SNAKE |
| `cicd-devops-guide.md` | kebab |
| `cli.md` | kebab |
| `access-pages.md` | kebab |
| `draw-user-guide.md` | kebab |
| `interview-qa-draw-v2.md` | kebab |
| `knowledge-graph-user-guide.md` | kebab |
| `perf-capacity-baseline.md` | kebab |
| `perf-plan-draw-v2.md` | kebab |
| `進度.md` | 繁体中文 |

### 3.2 子目录用途

| 子目录 | 文件数 | 用途 |
| --- | --- | --- |
| `lessons/` | 3 | 调试纪律 + 历史教训（保持） |
| `insights/` | 6 | 设计洞察（保持） |
| `agents/` | 已存在 | agent 文档（保持） |
| `fix-compass/` | 7 | 2026-03-09/10 的早期 fix 笔记，与 lessons/ 重叠 |

### 3.3 docs/fix-compass/ 内容

7 个文件，全 2026-03-09 ~ 2026-03-10：
- 2026-03-09-01-cli-build-entrypoint.md
- 2026-03-09-02-cli-positional-flags.md
- 2026-03-09-03-minio-presign-public-endpoint.md
- 2026-03-09-04-go-zip-root-detection.md
- 2026-03-09-05-worker-go-toolchain-version.md
- 2026-03-09-06-neo4j-batched-writes.md
- 2026-03-10-01-admin-access-quick-login.md

定位：早期 fix 笔记，与 `docs/lessons/` 体系重叠 → **阶段 4 归档**

### 3.4 docs/進度.md 内容

繁体中文标题，10 个 commit / 24 个文件改动的总结，看起来是某次大改动的完工 log → **阶段 4 归档**

## 4. 性能数据三分裂

| 位置 | 内容 |
| --- | --- |
| `benchmarks/` | 172K, 22 文件 — 性能基准结果 |
| `perf-reports/` | 72K, 7 文件 — 性能报告 |
| `docs/perf-capacity-baseline.md` | docs 根，能力基线文档 |
| `docs/perf-plan-draw-v2.md` | docs 根，Draw V2 性能计划 |

**阶段 3** 全部合并到 `docs/perf/`：
- `docs/perf/benchmarks/` ← `benchmarks/*`
- `docs/perf/reports/` ← `perf-reports/*`
- `docs/perf/capacity-baseline.md` ← `docs/perf-capacity-baseline.md`
- `docs/perf/draw-v2-plan.md` ← `docs/perf-plan-draw-v2.md`
- `docs/perf/README.md` 新增索引

## 5. errors/ 实际内容（决定删而非归档）

| 文件 | 内容 |
| --- | --- |
| `error.txt` | "1 of 3 errors / Next.js (14.2.35) is outdated" 报错 dump |
| `files浏览器.md` | "containerH / 580" 浏览器 inspect 记录 |
| `zoom.txt` | 单行数字 |
| `image.png` | 351K 截图 |

全部是早期 debug 时随手粘贴的临时文件，无保留价值 → **阶段 1 删**

## 6. bugs/ 实际内容

`bugs/neo4j-high-cpu-callgraph.md` — neo4j 高 CPU 笔记，是个真实历史 bug 记录。

定位：与 `docs/lessons/` 体系重叠（lessons 已有 `gotip-ssa-panic-gin-demo.md` 等同类） → **阶段 2 归档** 而非删

## 7. verification_docs/ 实际内容

2 个文件（2026-02-21 后没动）：
- `feature_summary.md`
- `verification_report.md`

M1 重构验证文档 → **阶段 2 归档** 而非删

## 8. 设计参照/ 处置

34M 中文目录名，238 个文件（设计参考素材），用户先前确认"移出仓库到本地参考目录"。
**阶段 1** 移到 `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/设计参照/`（仓库父目录，与 code-scalpel 同级）。
