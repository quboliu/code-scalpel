# 03 方案设计

## 候选方案

### 方案 A：只抽 `resolveCommandLabel`

把 `commandLabel` 的 `useMemo` 变成一个纯函数。

优点：改动很小。

缺点：skill command 拉取、loading 和 rows 构建仍留在 `Composer.tsx`，Module 深度不足。

### 方案 B：抽 `useCommands` hook

新增 `useCommands.ts`：

```ts
useCommands({
  registry,
  query,
  command,
  translate,
})
```

返回：

- `commandRows`
- `loading`
- `commandLabel`

内部负责：

- 根据 `registry.skillCommandQuery` 拉取 skill commands。
- 映射后端 skill response。
- 调用 `buildCommandRows(...)`。
- 解析 armed command label。

优点：接口小，隐藏的行为多，能用 hook 测试覆盖 runtime。

缺点：新增一个 hook 文件。

### 方案 C：抽更大的 `useComposerRuntime`

把 `@` 候选、`/` 命令、trigger 和键盘状态都抽出去。

优点：`Composer.tsx` 更薄。

缺点：改动过大，容易把 textarea/IME/键盘导航也卷进去，本轮风险不必要。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `web/app/src/components/composer/useCommands.ts`。
2. `Composer.tsx` 使用 `useCommands`，移除直接 `api` import、`SkillCommand` import、skill command effect 和 command label memo。
3. `index.ts` 导出 `useCommands`。
4. 新增 `composer-commands.test.tsx`，用 mocked `api.composer.skillCommands` 验证：
   - 拉取 skill command 并生成 rows。
   - `query=null` 时 rows 为空但仍可解析 armed command label。
   - skill API 失败时 rows 退化为空且 loading 结束。
5. 运行前端目标测试、build、部署和真实交互验证。

## 兼容性

- `/` 命令行 `CommandRow` 结构不变。
- `CommandChip` props 不变。
- built-in command arm 与 skill command arm 逻辑不变。
- API 请求参数保持 `{ target_type, engine, scope: 'available' }`。

## 回滚方案

无数据库和 API 变更。若出现 UI 回归，回滚本 commit 即可。

## 验证方案

- `cd web/app && npm test -- src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts`
- `cd web/app && npm run build`
- `git diff --check`
- `docker compose -f deployments/docker-compose.yml up -d --build frontend`
- 使用 `frontend-verify` 在真实 `/workbench/doc` 输入 `/` 并选择一个 command，确认 command chip 出现且 console error 为 0。
