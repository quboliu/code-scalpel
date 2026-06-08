# 02 现状分析

## 当前实现

`Composer.tsx` 当前同时包含：

- `skillCommands` state。
- `skillsLoading` state。
- `useEffect` 调 `api.composer.skillCommands(...)`。
- 后端 skill response 到 `SkillCommand` 的映射。
- `commandRows` 的 `useMemo`。
- `commandLabel` 的 `useMemo`。

已有 Module：

- `commandGroups.ts`：负责 `/` command 行的分组与排序，是纯函数 Module。
- `CommandChip.tsx`：只负责已 arm command 的 chip UI。
- `MentionPopover.tsx`：只负责 popover row 呈现。

## 架构摩擦

`Composer.tsx` 是共享对话输入器，但现在混有 command 数据运行态。按 deletion test，如果删除这些 command runtime 代码，复杂度会分散到各表面或被迫塞回 UI 主组件；这说明它值得成为一个更深的 Module。

当前问题：

- Composer UI 同时知道 API、后端 DTO 映射、命令排序、chip label fallback。
- command runtime 缺少专项测试，只能靠更高层 UI 间接覆盖。
- `CommandChip` 本身很薄，不适合承载这些数据规则。

## 上下游影响

- 上游：surface registry 仍传入 built-in commands 与 `skillCommandQuery`。
- 中游：新增 `useCommands` hook 负责拉取、映射、分组和 label 解析。
- 下游：`Composer` 只消费 hook 输出，把 rows 给 `MentionPopover`，把 label 给 `CommandChip`。

## ADR 约束

ADR 0015 要求 `/` 命令复用 Skill 系统，执行语义为 arm-the-turn。本轮只移动前端运行态位置，不改变该语义。
