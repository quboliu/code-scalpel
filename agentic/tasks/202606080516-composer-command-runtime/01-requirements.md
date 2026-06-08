# 01 需求分析

## 背景

Composer 的 `@` 引用展示路径已经连续收敛到 `referencePresentation`。继续看 `/` 命令路径时，发现 `Composer.tsx` 仍直接承担多项 command runtime 规则：

- 拉取 skill-backed `/` 命令。
- 处理请求取消与 loading。
- 将后端 skill 响应映射为 `SkillCommand`。
- 调用 `buildCommandRows(...)` 做分组与页相关排序。
- 解析已 arm 的 `ComposerCommand` 应显示在 `CommandChip` 上的 label。

这些规则属于 `/` 命令候选运行态，不是 textarea 与键盘导航本身。

## 目标

- 抽出共享 `useCommands` Module，集中 `/` command runtime。
- `Composer.tsx` 不再直接 import `api` 或维护 `skillCommands` state/effect。
- 保持 `/` 命令来源、分组、排序、arm-the-turn 语义不变。
- 补测试覆盖 skill command 拉取、分组、loading 与 armed command label fallback。

## 非目标

- 不改 `buildCommandRows(...)` 的排序算法。
- 不改 `CommandChip` 视觉。
- 不改 command API。
- 不改 `ComposerCommand` 结构。
- 不改 `@` 引用候选逻辑。

## 用户故事

- 作为维护者，我希望 `/` 命令的数据运行态集中在一个 hook 中，而不是混在 Composer UI 主流程里。
- 作为后续开发者，我希望调整 skill command 拉取或 chip label fallback 时，有一个明确入口和测试面。

## 输入输出

- 输入：`ComposerRegistry`、当前 slash query、已 arm 的 `ComposerCommand`、i18n translate 函数。
- 输出：`commandRows`、`commandsLoading`、`commandLabel`。

## 影响范围

- `web/app/src/components/composer/Composer.tsx`
- 新增 `web/app/src/components/composer/useCommands.ts`
- 新增 `web/app/src/__tests__/components/composer-commands.test.tsx`
- `web/app/src/components/composer/index.ts`
- 任务文档。

## 风险

- 如果 effect 依赖处理错误，skill command 可能不刷新或重复刷新。
- 如果 loading 语义改变，MentionPopover 可能显示错误状态。
- 如果 label fallback 改变，已 arm 的 command chip 可能显示不同文本。

## 验收标准

- `Composer.tsx` 不再直接 import `api` 或 `SkillCommand`。
- `/` command runtime 集中在 `useCommands.ts`。
- Composer 相关测试通过。
- 前端 build 通过。
- 重建 `frontend` 容器并做真实 `/` 命令交互验证。
