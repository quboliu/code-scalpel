# 需求分析

## 任务信息

- Task ID: 202605250246-repo-cleanup-stages-1-4
- 日期: 2026-05-25
- 任务级别: A（多目录改动 / 多文件归档 / 无产品代码逻辑变更）

## 需求背景

v1.1 发布后用户反馈"目录结构混乱"。已做完整全局扫描，识别出：

- 顶层物理冗余（build 产物 / 中文目录 / 早期随手记）
- 多份 M1 重构早期腐烂文档（2026-02-21 后没动）
- 性能数据三处分裂（benchmarks/ + perf-reports/ + docs/perf-*.md）
- docs/ 内部命名风格不一致（大小写混 / 繁体中文 / 平铺无分类）

完整诊断见对话上下文（v1 阶段性结束讨论）。

## 目标

按既定 4 阶段清理：

1. 物理删除 gitignored 冗余（含 bin/ / 顶层 ELF / errors/ / 设计参照/ 移出）
2. 归档 M1 腐烂文档 + bugs/ + verification_docs/ + 顶层 test_agent_api.sh
3. 合并 benchmarks/ + perf-reports/ + docs/perf-*.md → docs/perf/
4. docs/ 内部重组 + 命名一致化 + 内链修复

每阶段独立 commit，便于审核与回滚。

## 非目标

- 不动 cmd/ / pkg/ / internal/ / proto/ Go 树（不改 import 路径）
- 不动 web/app/ 前端代码
- 不动 tasks/ 已有任务文档（阶段 5 归档另立任务）
- 不改 .gitignore（保留所有现有忽略条目，包括已删除目录的，防止再次提交）

## 输入

- 顶层目录 / 文件全部 inventory
- 各目录大小 / 文件数 / 最近修改时间 / git tracked 状态
- 用户授权"激进版"清理

## 输出

| 阶段 | 改动 |
| --- | --- |
| 阶段 1 | 物理删除 bin / 顶层二进制 / errors / 移走 设计参照 |
| 阶段 2 | git mv 6 类腐烂内容到 docs/archive 与 scripts/legacy |
| 阶段 3 | 性能数据合并 + docs/perf/README.md 索引 |
| 阶段 4 | docs/ 6+ 个文件重命名 + 内链跟随 |
| 文档 | 本 task 5 份交付文档 + commands.md |

## 约束

- 用 `git mv` 而非 `rm + add`，保留文件历史
- 每阶段独立 commit，commit message 标注阶段编号
- 阶段 4 必须 grep 全仓库 `.md` 找内链并更新
- 路由漂移脚本（scripts/check-routes-drift.sh）必须仍报 0 mismatch
- 不删除任何被 git 追踪的实质内容（即使过时也只是归档）

## 风险

- 阶段 4 移动文件后可能漏更新某些 `.md` 内链 → 用 grep 校验
- 设计参照/ 是用户资源，move 而非 rm，目标位置仓库父目录
- bugs/neo4j-high-cpu-callgraph.md 历史价值未知 → 归档不删

## 验收

- VC1: `git log --oneline -5` 显示 4 个清晰阶段 commit
- VC2: 仓库根目录 `ls -d */ + ls -1 *.md` 干净（无 M1 plan、无 errors / bugs / verification_docs / benchmarks / perf-reports）
- VC3: 顶层 ELF 二进制全部消失
- VC4: `bash scripts/check-routes-drift.sh` 仍 0 mismatch
- VC5: `grep -rn 'docs/PROJECT_OVERVIEW\|docs/cicd-devops-guide\|docs/INTERVIEW_QA\|docs/draw-user-guide\|docs/knowledge-graph-user-guide\|docs/interview-qa-draw-v2\|docs/perf-capacity-baseline\|docs/perf-plan-draw-v2\|docs/進度\|verification_docs\|^IMPLEMENTATION_PLAN\|^REFACTORING_PLAN\|^TASK\.md' --include='*.md' .` 无结果
