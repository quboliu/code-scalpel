# 03 方案设计

照搬 `202606050108` 方案 A，针对本卡差异微调。

## 变更（DiagramParadigmWorkspace.tsx）

1. 删 import `coverGradient`（L42）与 `grad` useMemo（L241）。
2. 删 72px 渐变 Hero（L254-259）。
3. body 顶部新增「中性图标块 + 标题列」同排：
   - 图标块：`h-10 w-10 rounded-lg border border-border/50 bg-muted/40`，内放 `GitFork h-5 w-5 text-muted-foreground`（白→中性，修白底白图标）。
   - 右列 `min-w-0 flex-1`：内含「标题 + visibility Badge」行（`justify-between`，加 `pr-14` 给 hover 态 Fork 按钮让位，避免 Badge 被压）+ 其下 `EngineBadge`。
4. 摘要 `mt-2`→`mt-3`，整行全宽；版本页脚不动。
5. `min-h-[196px]`→`min-h-[168px]`（去 72px 条后避免过空；`h-full` 仍保行内等高）。
6. Fork 按钮（hover 显示）逻辑不动。

## 兼容性 / 回滚

纯展示层；不动数据/接口；`coverGradient` 函数与单测保留。`git revert` 可回滚。

## 验证

tsc + next build；tag-color 单测；frontend-verify 打 live `/diagram-sets`「图范式」Tab：无色条、图标可见、Fork 按钮 hover 不压 Badge、量化 gradient 内联背景=0、console error=0。
