# 05 交付 — 测试体系现状审计（分析任务，无代码改动）

## 任务
回答：为何全栈验证靠临时脚本？现有测试体系是否完善？给结论。

## 一手证据

### main 上固化健全的层（unit + CI）
- 159 Go 测试 + 26 前端 vitest；Makefile 分层(test-unit/integration/e2e/all/coverage/frontend)；
  CI ci.yml 每 push 跑 lint+单测(race+coverage,<10% 警告)+agent-evals+build+前端(lint/vitest/build)；
  ~20 per-feature smoke 脚本 + 4 隔离验证栈(deployments/*-verify.yml) + frontend-verify skill。

### main 上薄弱/缺失的层（deployed / e2e）
- tests/{integration,e2e,agent_evals} 合计仅 5 个 *_test.go；CI 不跑 integration/e2e、不跑 smoke；
  无全栈回归总入口；asset 鉴权/可见性/IDOR 域只有单测、无 deployed 三态固化 smoke。

### 关键发现（验证纠偏，避免误判）
**工业级测试体系其实已建好，但建在未合并分支 `feat/complete-test-system` 上，从没 merge 进 main。**
该分支（merge-base 2026-06-01 13:32）独有这些 main 没有的文件：
- `tests/graphtest/{canonical,facts,graph,invariants,*_test}.go`（契约/不变量库，真北脊梁）
- `scripts/test-stack.sh` + `deployments/docker-compose.test-deps.yml`（tmpfs 隔离测试依赖栈）
- `.github/coverage-floor`(=28，覆盖率棘轮，替代 main 的<10% 警告)
- `tests/integration/canary_test.go`(fail-closed canary) + `tests/testutil/stack.go`(RequireTestStack 护栏)
- `agentic/tasks/202606011406-industrial-test-system/`(D1-D16 设计 + 切片 0/1/2/6 交付)
截至 2026-06-09：**main 领先该分支 206 commits，分支领先 8**——分支已显著陈旧，land 需先 rebase 到当前 main。

## 结论
测试体系 unit/CI 层健全；deployed/e2e 层在 **main 上缺失**——但不是没建，而是**整套工业 e2e infra
stranded 在未合并的 `feat/complete-test-system` 分支上、且已陈旧 206 commits**。CLAUDE.md 要求症状级
验证，main 上无固化 harness 可用 → 故每次 ad-hoc。这是"建好没合并 + 分支腐化"，不是"没建"。

## 建议（待用户拍板）
1. **优先**：评估 + rebase `feat/complete-test-system` 到当前 main 再 merge，把隔离测试栈 + graphtest
   契约库 + 覆盖率棘轮 + fail-closed 落到 main（206 commit 跨度，新文件多为 additive，CI/coverage-floor
   可能与 main CI 演进冲突，需 review）。
2. 之后增量补 asset-auth/visibility/IDOR 的 e2e（该分支建于我本 session 改动之前，不含此域）。
3. 把今日 ad-hoc 全栈检查固化进 tests/e2e 或 scripts/full-stack-smoke.sh，纳入 test-e2e。

## 执行进度（2026-06-09）
- ✅ 建议1：feat/complete-test-system 已 merge 进 main（87fed82c）+ skill 审查落地候选1（IR 良构契约收敛，commit 8b6a02fc）。
- ✅ 建议2：asset-auth/IDOR e2e 已固化（tests/integration/asset_auth_test.go，commit c8a34046）——
  TestAssetReadAuthorization（owner 200 / 非 owner 403 越权防线）+ TestSkillMutateIDOR（IDOR 全 403）+
  testutil.Client 补 Put。对完整 deployments 栈跑全 PASS。调试纪律记录：toggle seed 可见性/自建临时项目
  都会与 bootstrap reconciler/异步清理打架致 flaky（curl 反复证产品正确），故只断言确定性安全方向。
- ⏳ 建议3（隔离全栈：test-deps.yml 加 server/worker，让 API e2e 进 CI/隔离 nightly）：**未做**。
  设计文档自己 defer 的「全栈 nightly 独立大工程」（build server/worker image + 全套 env + seed + healthcheck）。
  做对不 flaky 需专门一轮，不宜在长 session 尾巴半成品硬上 → 建议立独立 task。现状 asset-auth e2e 已可对
  任意完整栈跑（CS_TEST_STACK=1 + TEST_API_BASE），仅缺隔离/CI 化。

## 方法论自省
本审计我第一版结论"graphtest/棘轮不存在=错记忆"本身是只看 main 的武断断言，验证（查分支/commit）
当场推翻——与本 session 反复印证的同一纪律：下结论前上到运行/查证产物，别只看一个面就拍板。
