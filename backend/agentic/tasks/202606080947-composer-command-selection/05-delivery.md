# 交付总结

## 任务目标

把 Composer 中 `/` 命令选择与装载当前 turn 的规则从 `Composer.tsx` 抽到独立 Module，让 `Composer.tsx` 更专注于输入器接线与渲染，同时保留 ADR 0015 定义的 arm-the-turn 语义。

## 实施内容

- 新增 `web/app/src/components/composer/useCommandSelection.ts`。
  - 提供 `useCommandSelection`。
  - 提供 `builtinIdFromCommandRow`、`skillSlugFromCommandRow`、`findBuiltinCommandConfig`。
  - 封装内置命令消费、未消费落 chip、Skill 命令落 `{ skillSlug }` 的规则。
- 更新 `web/app/src/components/composer/Composer.tsx`。
  - 删除本地 `armCommand` / `selectCommandRow`。
  - 保留 `stripTriggerFragment()` + `closeTrigger()` 作为 `onAfterSelect` 接入新 hook。
- 更新 `web/app/src/components/composer/index.ts` 导出新 Module。
- 新增 `web/app/src/__tests__/components/composer-command-selection.test.tsx`。

## 验证结果

- Composer 相关目标测试通过：10 个测试文件、46 个测试。
- `npm run build` 通过。
- `git diff --check` 通过。
- `docker compose -f deployments/docker-compose.yml up -d --build frontend` 已执行，前端容器已重建部署。
- 前端 `http://localhost:3000` 返回 200。
- 后端 `http://localhost:8080/health` 返回 healthy。
- 真实 `/workbench/doc` 页面输入 `/` 并选择 `/auto_tag` 后，command chip 正常出现，文本为 `auto_tag`，`CONSOLE_ERRORS: 0`。

## 闭环结论

本任务已闭环。`/` 命令的选择与 arm-the-turn 规则现在有独立 Module 和专项测试；`Composer.tsx` 少了一段命令业务规则，继续向“共享输入器接线层”收敛。后续如果要调整内置命令消费、Skill 命令装载或命令行 key 解析，应优先从 `useCommandSelection` 开始。
