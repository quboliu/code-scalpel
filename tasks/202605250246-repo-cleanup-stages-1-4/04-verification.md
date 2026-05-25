# 部署与验证

## 文档信息

- Task ID: 202605250246-repo-cleanup-stages-1-4
- 日期: 2026-05-25

## 1. 部署

纯仓库内文件移动，无服务部署、无 docker 重建、无 schema 变更。

## 2. 静态校验

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 路由漂移脚本 | `bash scripts/check-routes-drift.sh` | ✅ 57 ↔ 57，mismatch 0 |
| 活文档无过时引用 | `grep -rnE '过时路径' --include='*.md' . \| grep -vE '(tasks\|docs/archive\|scripts/legacy)/'` | ✅ 0 命中 |
| 顶层目录干净 | `ls -d */` | ✅ 13 项（去掉了 bin/errors/node_modules/设计参照/bugs/verification_docs/benchmarks/perf-reports） |
| 顶层文件干净 | `ls *.md *.sh` | ✅ 仅 README.md / CLAUDE.md / AGENTS.md / GIT-WORKFLOW.md / THIRD_PARTY_NOTICES.md / Makefile / go.mod / go.sum / TODO，无 IMPLEMENTATION_PLAN/REFACTORING_PLAN/TASK.md/test_agent_api.sh |
| 阶段独立 commit | `git log --oneline -5` | ✅ `1059810 stage 4` → `fdfffee stage 3` → `f4fbe5c stage 2`（阶段 1 无 git 变化） |

## 3. 验收逐条结果

| 编号 | 验收项 | 结果 |
| --- | --- | --- |
| VC1 | git log 显示 3 个清晰阶段 commit（阶段 1 无变化） | ✅ |
| VC2 | 仓库根目录干净 | ✅ 13 个目录 + 8 个 md/Makefile/go.* 文件 |
| VC3 | 顶层 ELF 二进制全部消失 | ✅ cli/server/worker/bin/ 全无 |
| VC4 | 路由漂移脚本仍 0 mismatch | ✅ |
| VC5 | 活文档无过时路径引用 | ✅ |

## 4. 清理前后对比

### 顶层目录

| 清理前（22 个） | 清理后（13 个） |
| --- | --- |
| benchmarks/ ❌ | cmd/ |
| bin/ ❌ | deployments/ |
| bugs/ ❌ | docs/ |
| cmd/ ✓ | example/ |
| deployments/ ✓ | internal/ |
| docs/ ✓ | pkg/ |
| errors/ ❌ | proto/ |
| example/ ✓ | scripts/ |
| internal/ ✓ | skills/ |
| node_modules/ ❌ | tasks/ |
| perf-reports/ ❌ | tests/ |
| pkg/ ✓ | web/ |
| proto/ ✓ |  |
| scripts/ ✓ |  |
| skills/ ✓ |  |
| tasks/ ✓ |  |
| tests/ ✓ |  |
| verification_docs/ ❌ |  |
| web/ ✓ |  |
| 原型设计/ ❌ |  |
| 设计参照/ ❌（移到仓库父目录） |  |

### 顶层文件

| 清理前 | 清理后 |
| --- | --- |
| IMPLEMENTATION_PLAN.md ❌ | README.md ✓ |
| REFACTORING_PLAN.md ❌ | CLAUDE.md ✓ |
| TASK.md ❌ | AGENTS.md ✓ |
| test_agent_api.sh ❌ | GIT-WORKFLOW.md ✓ |
| README.md ✓ | THIRD_PARTY_NOTICES.md ✓ |
| CLAUDE.md ✓ | TODO ✓ |
| 等等 ✓ | Makefile / go.mod / go.sum ✓ |
| cli / server / worker (ELF) ❌ |  |

## 5. 已知遗留

无。所有阶段 1-4 计划项均落地。阶段 5（`tasks/_archive/` 归档 6 个月前的任务）
按原设计另立任务执行。

## 6. 风险评估

- 旧 task 文档里仍引用旧路径是预期行为（历史叙述）—— 不应改
- `f48d064 原型设计目录合并` commit 是上一次会话期间外部产生的，本任务未涉及
- `.gitignore` 保留所有现有条目（包括 `bin/` / `cli` / `server` / `worker`），
  即使物理目录已清也防止再次提交
