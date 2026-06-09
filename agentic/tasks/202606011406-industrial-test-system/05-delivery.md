# 05 交付总结与闭环

- task-id: `202606011406-industrial-test-system`
- 级别: P（CI 闸门 + 部署相关 + 迁移测试）
- 状态: **阶段性闭环**（地基 + 真北脊梁切片已落地验证；广度切片列 backlog）

## 一、任务目标回顾

把 Code Scalpel 「一堆还不错的测试」升级为有明确哲学、有闸门、有项目专用工具的**工业级测试体系**，服务两大真北：产品可靠性 + 无畏重构。

## 二、协作模式纪实（用户授权的三方 grill 共识）

用户睡前授权：剩余设计决策由 Claude 主持，**codex(gpt-5.5) + opencode(deepseek) + claude subagent** 三方 grill 至共识，再实施。
- agy 因需 OAuth 交互登录不可用 → opencode 替补；gemini 网络/信任目录报错弃用。
- D1–D5 与用户当面 grill 达成；**D6–D16 经三方评审 → 主持人汇总分歧裁决 → confirm 轮三方均回 CONSENSUS** 定稿（详见 03-design.md）。
- 实施阶段 codex 干脏活（pkg/ir 测试、迁移测试），Claude 全部 review + 独立跑通验证（不盲信 codex），codex 不碰 live docker stack。

## 三、已完成并验证的切片（症状级证据见 04-verification.md）

| 切片 | 内容 | 状态 |
| --- | --- | --- |
| 设计 | D1–D16 测试体系决策树，三方共识 | ✅ 定稿 |
| 0 | CI 起一次性隔离依赖栈（tmpfs+端口偏移）+ fail-closed canary + 主栈污染护栏 | ✅ 验证+commit b791412 |
| 1 | testutil NewClient fail-closed 改造，废除默认连 localhost 主栈隐患 | ✅ 验证+commit 5737561 |
| 2 | graphtest 契约库（IR 不变量+contract facts+canonical 动态派生+图谱层）+ pkg/ir GoConverter 首个 contract 测试 | ✅ 验证+commit 5737561/c7550db |
| 6 | 覆盖率从 10% warning 升级为 floor 棘轮（只升不降，floor=28） | ✅ 验证+commit c7550db |
| 5 | 迁移测试（验证真实 schema 链 AutoMigrate+bootstrap，审计孤儿 sql） | ✅ 起栈真跑+幂等+commit |

### 核心交付物
- **隔离测试栈机制**：`deployments/docker-compose.test-deps.yml` + `scripts/test-stack.sh`，tmpfs 用完即焚、物理隔离主栈，经实测对主栈零影响。
- **`tests/graphtest` 契约断言库**（真北脊梁）：把「分析产物正确性」在无 ground truth 下降维为「结构不变量 + contract facts + canonical 校验」，复用 pkg/graph/neo4j 的 vocab 校验单一来源；IR 层纯函数 unit 可跑，图谱层 integration 可跑。这是项目专用测试工具，也是后续多语言护栏的底座。
- **fail-closed + 棘轮 CI**：高层测试从「写了被 skip 假绿」变为「真跑且见红绿」；覆盖率不退化。

## 四、Backlog（剩余切片 + 实施路径，按真北优先级）

> 这些是本期未完成项，诚实标注，非「已完成」。多数有明确实施路径，部分可继续派 codex 流水线。

| 切片 | 内容 | 阻塞/路径 |
| --- | --- | --- |
| 3 | MVP gate 改调 graphtest（DRY） | graphtest 图谱层已覆盖其 query 模式；改造需全栈预加载 gin 项目验证，P 级谨慎 |
| 4 | **多语言 worker contract-facts 哨兵**（Rust/Py/TS/C/Cpp/Java）| 真北直接落地，但需起真重引擎（Joern/SootUp/rust-analyzer）+ 设计「Go 测试触发跨语言 worker」基建，属 analyzer-integration nightly 层，重 |
| 5b | 迁移链抽成 `database.MigratePostgres(db)` 供生产/测试共用 | 当前迁移测试复刻 main.go 逻辑有漂移风险；抽函数消除（P 级动启动路径，谨慎） |
| **实证** | **graphtest 已抓到首个真实线索**：Java converter 对 call graph 产 `cgnode:<id>` 悬空 CALLS 边（无对应节点），被 `AssertValidIR` 判 dangling | 待查是 converter bug 还是写图时补偿——这正是 graphtest 不变量的价值实证 |
| 7 | **pipeline 失败模式**（超时/worker崩溃/重复job/部分写图/重试幂等）+ **增量分析正确性** + **依赖 down 降级** | 三方 MISSING 共识高价值；需起 worker + 故障注入 |
| 8 | 前端 Playwright smoke（纯前端断裂点） | 需全栈隔离环境；前端 e2e 易 flaky |
| 9 | agent-eval 扩展（pass@k nightly 趋势 + 可选 LLM-judge） | 现有确定性 grader 保留 PR 门；扩 case 需定目标数+owner |
| — | **全栈 nightly workflow** | 需 CI 能 build server/worker image（含重引擎），是独立大工程；现 dep-only integration 已进 PR 门，需 server 的 e2e/mvp_gate 待此 |
| — | 图谱语义正确性 oracle（源码对账 grep 单向漏召回 + 运行时 trace） | D5 挂起，用户要求后续单开 |
| — | testify 引入 + fixture loader（切片1.5） | 已定方向（新测一律 require），本期未动存量，随补测推进 |

## 五、闭环结论

- **达成**：测试体系的**地基（fail-closed 隔离栈 CI）+ 真北脊梁（graphtest 契约库 + IR 层正确性护栏）+ 不退化闸门（覆盖率棘轮）** 已落地并经症状级验证，全部 commit+push 到 `feat/complete-test-system`。
- **诚实声明**：这是工业级测试体系的**骨架与最高优先级切片**，不是「全部完成」。广度切片（多语言哨兵、失败模式、前端 e2e、全栈 nightly）已有清晰设计与实施路径，列 backlog 待续。
- **后续建议**：① 开 PR 触发远端 CI 验证 integration-deps job；② 优先推进切片 4（多语言哨兵）与切片 7（失败模式），它们最贴近真北；③ 全栈 nightly 需先解决 CI image build。
