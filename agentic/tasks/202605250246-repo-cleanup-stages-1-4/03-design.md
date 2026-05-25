# 方案设计

## 文档信息

- Task ID: 202605250246-repo-cleanup-stages-1-4
- 日期: 2026-05-25

## 1. 设计目标

按 v1 阶段性结束讨论中确定的目标布局，**分 4 个独立 commit** 完成清理。
每个 commit 都满足：
- 改动范围聚焦（一阶段一类操作）
- 可独立 revert
- 路由漂移脚本仍 0 mismatch
- 内部 markdown 链接无破损

## 2. 阶段 1 实施步骤

```bash
# 删除已 gitignored 的物理冗余
rm -rf bin/                 # 6 个二进制构建产物
rm cli server worker        # 3 个顶层 ELF（已 gitignored）
rm -rf errors/              # 4 个早期 debug 随手记
rm -rf node_modules/        # 顶层意外的 node_modules（不该有）

# 移出仓库（保留素材，但脱离 git 仓库范围）
mv 设计参照/ ../设计参照/

# git 不会有任何变化（所有这些都已 ignored）
# 但要 commit 阶段 1 也"消耗"一个 commit 槽位 —— 不 commit 也可以
# 决策：阶段 1 不 commit，直接进阶段 2（git 干净，commit 只标记后续阶段）
```

**注**：阶段 1 没有 git 变化，不产生 commit。但作为执行步骤独立完成，方便复盘。

## 3. 阶段 2 实施步骤

```bash
# 创建归档目录结构
mkdir -p docs/archive/m1-refactoring
mkdir -p docs/archive/bugs-pre-v1
mkdir -p scripts/legacy

# git mv 保留历史
git mv IMPLEMENTATION_PLAN.md docs/archive/m1-refactoring/
git mv REFACTORING_PLAN.md docs/archive/m1-refactoring/
git mv TASK.md docs/archive/m1-refactoring/
git mv verification_docs docs/archive/m1-refactoring/verification-docs
git mv bugs/neo4j-high-cpu-callgraph.md docs/archive/bugs-pre-v1/
git mv test_agent_api.sh scripts/legacy/test-agent-api.sh

# 清掉空的 bugs/
rmdir bugs

# commit
git commit -m "chore(repo): archive M1 plans + early bugs + standalone test script (cleanup stage 2)
task: 202605250246-repo-cleanup-stages-1-4"
```

## 4. 阶段 3 实施步骤

```bash
mkdir -p docs/perf/benchmarks docs/perf/reports

# 把 benchmarks/* 和 perf-reports/* 全部 git mv 进去
for f in benchmarks/*; do git mv "$f" docs/perf/benchmarks/; done
for f in perf-reports/*; do git mv "$f" docs/perf/reports/; done

# docs 根里的 perf-*.md 也进去
git mv docs/perf-capacity-baseline.md docs/perf/capacity-baseline.md
git mv docs/perf-plan-draw-v2.md docs/perf/draw-v2-plan.md

rmdir benchmarks perf-reports

# 写 docs/perf/README.md 索引（描述 benchmarks/ reports/ capacity-baseline.md / draw-v2-plan.md 各自是什么）

git commit -m "chore(docs): consolidate perf data into docs/perf/ (cleanup stage 3)
task: 202605250246-repo-cleanup-stages-1-4"
```

## 5. 阶段 4 实施步骤

```bash
# 5.1 重组 docs/ 顶层文件
mkdir -p docs/architecture docs/guides docs/interviews docs/archive/progress docs/archive/fix-compass

git mv docs/PROJECT_OVERVIEW.md docs/architecture/overview.md
git mv docs/INTERVIEW_QA.md docs/interviews/general.md
git mv docs/interview-qa-draw-v2.md docs/interviews/draw-v2.md
git mv docs/draw-user-guide.md docs/guides/draw-user-guide.md
git mv docs/knowledge-graph-user-guide.md docs/guides/knowledge-graph-user-guide.md
git mv docs/cicd-devops-guide.md docs/guides/cicd.md

# 5.2 归档过时文档
git mv docs/進度.md docs/archive/progress/draw-v3-progress-zh.md
for f in docs/fix-compass/*; do git mv "$f" docs/archive/fix-compass/; done
rmdir docs/fix-compass

# 5.3 内链跟随
# grep 全仓库找所有引用了被移动文件的 .md，跟随更新
for old_new in \
    "docs/PROJECT_OVERVIEW.md docs/architecture/overview.md" \
    "docs/INTERVIEW_QA.md docs/interviews/general.md" \
    "docs/interview-qa-draw-v2.md docs/interviews/draw-v2.md" \
    "docs/draw-user-guide.md docs/guides/draw-user-guide.md" \
    "docs/knowledge-graph-user-guide.md docs/guides/knowledge-graph-user-guide.md" \
    "docs/cicd-devops-guide.md docs/guides/cicd.md" \
    "docs/perf-capacity-baseline.md docs/perf/capacity-baseline.md" \
    "docs/perf-plan-draw-v2.md docs/perf/draw-v2-plan.md" \
    "verification_docs docs/archive/m1-refactoring/verification-docs" \
    "IMPLEMENTATION_PLAN.md docs/archive/m1-refactoring/IMPLEMENTATION_PLAN.md" \
    "REFACTORING_PLAN.md docs/archive/m1-refactoring/REFACTORING_PLAN.md" \
    "TASK.md docs/archive/m1-refactoring/TASK.md" \
; do
    old=$(echo $old_new | cut -d' ' -f1)
    new=$(echo $old_new | cut -d' ' -f2)
    grep -rln "$old" --include='*.md' .
    # 跟踪每条 hit 手动审，避免误改 task 文档历史叙述
done

git commit -m "chore(docs): reorganize docs/ + archive 進度.md and fix-compass (cleanup stage 4)
task: 202605250246-repo-cleanup-stages-1-4"
```

**内链跟随策略**：

- 不盲改 `tasks/<task-id>/` 下的旧 task 文档（它们是历史叙述，引用旧路径
  是事实，不应改）
- 只改"活文档"：README.md / CLAUDE.md / AGENTS.md / GIT-WORKFLOW.md /
  docs/ 下的 README + access-pages.md + cli.md 等

## 6. 阶段编号与 commit 关系

| 阶段 | git 变化 | commit |
| --- | --- | --- |
| 1 | 无（仅物理删 gitignored 文件） | 不 commit |
| 2 | 6 个文件归档 | 1 commit |
| 3 | benchmarks + perf-reports + 2 个 perf-*.md 合并 | 1 commit |
| 4 | docs 重组 + 8 个文件迁移 + 内链跟随 | 1 commit |
| 闭环 | 添加 task 04/05 + commands.md | 1 commit |

总计 4 个 commit。

## 7. 兼容性

- 不动 Go import 路径（cmd/pkg/internal/proto 不动）
- 不动 web/app 任何代码
- 不动 deployments/
- 路由漂移脚本（scripts/check-routes-drift.sh）只看 `docs/access-pages.md` 与
  `web/app/src/app/**/page.tsx`，本次不动这两处 → 仍 0 mismatch

## 8. 回滚

每个阶段独立 commit，可单独 revert 而不影响其他阶段。
