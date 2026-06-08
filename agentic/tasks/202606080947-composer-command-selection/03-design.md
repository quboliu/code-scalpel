# 方案设计

## 候选方案

### 方案 A：保持现状，只补集成测试

优点是改动最少。缺点是命令选择规则仍留在 `Composer.tsx`，后续维护者理解 Composer 时仍要同时读 UI 渲染、键盘导航、命令装载与引用选择。这个方案不能继续提升 locality。

### 方案 B：抽出纯函数，不抽 hook

可以把 `row.key` 到 `ComposerCommand` 的映射抽为纯函数。优点是测试简单。缺点是内置命令 `run()`、触发片段清理、关闭浮层、索引选择等真实行为仍需要留在 `Composer.tsx`，抽出的 Module 太浅。

### 方案 C：抽出 `useCommandSelection`

新增 `useCommandSelection`，接口接收 `commandRows`、内置 `commands`、`onCommandChange` 和 `onAfterSelect`。Module 内部封装 `selectCommandRow(index)` 与 `armCommand(row)`，同时导出少量纯 helper 供测试表达关键映射规则。

优点是：

- Interface 小，Implementation 覆盖真实命令选择行为。
- 与既有 `useReferenceSelection` 对齐。
- 测试可以直接覆盖内置消费语义、Skill arm-the-turn、缺失索引保护。

## 最终方案

采用方案 C。

## Module Interface

新增：

```ts
useCommandSelection({
    commandRows,
    commands,
    onCommandChange,
    onAfterSelect,
})
```

返回：

```ts
{
    selectCommandRow: (index: number) => void
    armCommand: (row: CommandRow) => void
}
```

辅助函数：

- `builtinIdFromCommandRow(row)`
- `skillSlugFromCommandRow(row)`
- `findBuiltinCommandConfig(commands, row)`

## 行为规则

- `selectCommandRow(index)`：
  - 找不到 row 时直接返回。
  - 找到 row 时调用 `armCommand(row)`。
- `armCommand(row)`：
  - 先调用 `onAfterSelect()`，保持现有先清理 UI 再处理命令的顺序。
  - 内置命令：
    - 从 `commands` 中按 `builtin` id 找配置。
    - 执行 `cfg?.run?.()`。
    - 返回 `true` 时停止，不调用 `onCommandChange`。
    - 其他返回值保持现状，调用 `onCommandChange({ builtin: cfg?.builtin })`。
  - Skill 命令：
    - 解析 `skill:` 后缀。
    - 调用 `onCommandChange({ skillSlug })`。

## 实施切片

1. 新增 `useCommandSelection.ts`。
2. 修改 `Composer.tsx`，删除本地 `armCommand` / `selectCommandRow`，改用 hook。
3. 修改 `index.ts` 导出新 Module。
4. 新增 `composer-command-selection.test.tsx`。
5. 跑 Composer 相关测试与前端构建。
6. 重建部署前端容器并进行真实页面冒烟。

## 兼容性

本次不改变 `ComposerCommand` 类型，不改变 registry，不改变命令 key 格式。现有父级调用方不需要迁移。

## 回滚方案

若验证发现命令选择行为异常，可回滚本次 commit。因为不涉及数据结构、后端接口和持久化迁移，回滚风险低。

## 验证方案

- 单元测试：
  - helper 能从 `CommandRow` 提取 builtin id 与 skill slug。
  - Skill 命令调用 `onAfterSelect` 并落 `{ skillSlug }`。
  - 内置命令 `run()` 返回 `true` 时不落 chip。
  - 内置命令未消费时落 `{ builtin }`。
  - 缺失索引不触发副作用。
- 构建：
  - `npm run build`
- 部署：
  - 重建 `frontend` 容器。
- 症状级验证：
  - 在 `/workbench/doc` 输入 `/`，选择命令，确认 chip 与浮层状态正常，console 无错误。
