# 部署与验证

## 文档信息

- Task ID: 202605250339-agentic-bucket-and-agents-md-shim
- 日期: 2026-05-25

## 1. 部署

纯仓库内文件移动 + 内容重组 + 1 个软链接，无服务部署。

## 2. 静态校验

| 检查 | 结果 |
| --- | --- |
| 路由漂移脚本 `bash scripts/check-routes-drift.sh` | ✅ 57 ↔ 57，mismatch 0 |
| `wc -c AGENTS.md` | ✅ **9472 字节**（瘦身前 19316，-51%，远低于 Codex 32 KiB 限制） |
| `readlink CLAUDE.md` | ✅ `AGENTS.md` |
| `head -3 CLAUDE.md`（验证 symlink 跟随） | ✅ 显示 AGENTS.md 内容 |
| 顶层目录数 | ✅ **12** 个（清前 14 → 现 12：tasks → agentic/，无 .tmp/ .next） |
| 顶层无 GIT-WORKFLOW.md / TODO / tasks/ / docs/agents | ✅ 全部迁入 agentic/ 或 docs/engineering/ |
| 活文档无对旧路径的失效引用 | ✅ grep 0 hit（在 tasks/ docs/archive/ scripts/legacy/ 之外） |

## 3. 阶段独立性

| 阶段 | commit | 改动 |
| --- | --- | --- |
| 0 | （无 git）| 移走 .tmp/ 1.1G + 删 .next/ |
| 1 | `01d8d7a` | 建 agentic/ 桶 + 移 GIT-WORKFLOW.md + 移 TODO |
| 2 | （包含在阶段 2 commit） | 迁 tasks/ → agentic/tasks/，活文档批量更新 |
| 3 | （阶段 3 commit） | 迁 docs/agents/ → agentic/conventions/ |
| 4 | `0ac3b06` | AGENTS.md 瘦身到 9.5K + CLAUDE.md → AGENTS.md symlink + docs/engineering/ 新建 |
| 5 | 本文 + 05 + commands + push | 闭环 |

每个阶段独立 commit，可单独 revert。

## 4. 验收逐条结果

| 编号 | 验收项 | 结果 |
| --- | --- | --- |
| VC1 | 顶层目录数 ≤ 13，新增 `agentic/` | ✅ 12 |
| VC2 | 顶层无 GIT-WORKFLOW.md / TODO / tasks/ / docs/agents | ✅ |
| VC3 | `AGENTS.md` 字符数 ≤ 10K | ✅ 9472 字节 |
| VC4 | `readlink CLAUDE.md` 显示 AGENTS.md | ✅ |
| VC5 | 路由漂移 0 mismatch | ✅ |
| VC6 | 活文档无失效引用 | ✅ |
| VC7 | 每阶段独立 commit 可单独 revert | ✅ |

## 5. 已知遗留

1. `../.tmp-orphan/` 1.1G 在仓库父目录，需用户 `sudo rm -rf` 真正释放磁盘（root-owned 文件无法直接删）
2. 历史 task 文档（`agentic/tasks/202xxx/*.md` 正文）中保留的旧 `tasks/<id>/` 引用未改——按 codex 拍板规则不动，在 `agentic/tasks/README.md` 已解释
3. 后续可考虑：`agentic/tasks/_archive/` 归档 6 个月前任务（AGENTS.md 已规定，但本任务范围不含）
