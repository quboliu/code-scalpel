# 命令与工具记录

## 文档信息

- Task ID: 202605250246-repo-cleanup-stages-1-4
- 日期: 2026-05-25

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `du -sh + find + stat` 复合 | 顶层目录大小 + 文件数 + 最近修改 + tracked 状态 | ✅ 22 顶层目录全盘点 |
| 2 | `ls -lh *.md *.go *.sum *.mod` | 顶层文件清单 | ✅ |
| 3 | `du -sh scripts/* + ls scripts/perf` | 定位 scripts 207M 来源 | ✅ `scripts/perf/node_modules` 已 gitignored |
| 4 | `file cli server worker && ls bin/` | 顶层 ELF 与 bin/ 内容 | ✅ 共 9 个二进制需删 |
| 5 | `head IMPLEMENTATION_PLAN.md / REFACTORING_PLAN.md / TASK.md / GIT-WORKFLOW.md` | 旧 plan 文件内容核对 | ✅ 全部 M1 早期，可归档 |
| 6 | `cat .gitignore` | 现有 ignore 规则确认 | ✅ bin/cli/server/worker 已 ignored |
| 7 | `head errors/* && ls bugs/ && ls verification_docs/` | 处置决策依据 | ✅ errors 删；bugs/verification 归档 |
| 8 | `head docs/進度.md && ls docs/fix-compass/` | 处置决策 | ✅ 进度归档；fix-compass 归档 |
| 9 | `rm -rf bin errors node_modules; rm cli server worker; mv 设计参照 ../设计参照` | 阶段 1 物理清理 | ✅ |
| 10 | `mkdir -p docs/archive/{m1-refactoring,bugs-pre-v1}`、`scripts/legacy` | 阶段 2 准备 | ✅ |
| 11 | `git mv ...` × 6 | 阶段 2 归档 | ✅ |
| 12 | `git commit stage 2` | f4fbe5c | ✅ |
| 13 | `mkdir -p docs/perf` + `git mv benchmarks docs/perf/benchmarks` + `git mv perf-reports docs/perf/reports` + 2 个 perf-*.md | 阶段 3 合并 | ✅ |
| 14 | 写 `docs/perf/README.md` | 索引 | ✅ |
| 15 | `git commit stage 3` | fdfffee | ✅ |
| 16 | `mkdir + git mv` × 8 + `git mv fix-compass/* docs/archive/fix-compass/` | 阶段 4 重组 | ✅ |
| 17 | `grep -rnE 'PROJECT_OVERVIEW\|...' --include='*.md' . \| grep -vE '(tasks\|docs/archive)/'` | 找活文档过时引用 | ✅ 找出 4 个文件需 fix |
| 18 | Read + Edit × 9 处 | 跟随更新内链 | ✅ |
| 19 | 再 grep 校验 | 应 0 hit | ✅ 0 hit |
| 20 | `bash scripts/check-routes-drift.sh` | 路由漂移仍干净 | ✅ 57 ↔ 57 mismatch 0 |
| 21 | `git commit stage 4` | 1059810 | ✅ |
| 22 | 写 04-verification.md + 05-delivery.md + commands.md | 闭环 | ✅ |
| 23 | `git commit + push` | 最终提交 | 待执行 |
