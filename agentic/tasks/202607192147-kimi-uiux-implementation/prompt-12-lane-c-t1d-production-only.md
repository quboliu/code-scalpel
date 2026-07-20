# Kimi K3 机械执行包：Lane C / T1-D 生产代码

这不是设计任务。Codex 已完成方案、API 与测试裁决；你只负责立即落盘四个页面的机械改动。护栏后第一轮读取只准读四个目标页、`ErrorState.tsx`、`button.tsx`，随后马上编辑。不要读 messages、历史测试、类型定义或评审长文，不要继续解释方案。不 commit、不 push。

## 护栏

- cwd：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- branch：`feat/202607192147-kimi-uiux-lane-c-ops`
- HEAD：`895c385118488605430b96867f934743e1df665f`
- `?? node_modules` 是预期测试 symlink，禁止碰。
- 不符立即停止；绝不切分支或触碰 main。

## 只准写

- `src/app/(dashboard)/tack/hooks/page.tsx`
- `src/app/(dashboard)/tack/memory/page.tsx`
- `src/app/(dashboard)/tack/skills/page.tsx`
- `src/app/(dashboard)/tack/tools/page.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/requests/lane-c-i18n.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1d-production.md`

禁止写测试、messages、globals、hf 组件、package/lock、Docker、其它文件和 `commands.md`。

## 机械改动

四页主列表 query 均解构 `isError`、`error`、`refetch`，并导入共享 `ErrorState`。渲染顺序固定：loading → error → 原有 empty/filter-empty → data。error 分支：

```tsx
<ErrorState
  title={t('tack.<page>.loadErrorTitle')}
  description={t('tack.<page>.loadErrorDescription')}
  error={error}
  onRetry={() => void refetch()}
  retryLabel={t('common.retry')}
/>
```

`<page>` 分别是 `hooks`、`memory`、`skills`、`tools`。裁决已经确定：产品代码直接引用这些未来 key；lane 阶段显示 raw key 不重要，集成 owner 会在部署前补齐六语言。禁止再讨论 fallback，也禁止改成 inline 华英 ternary。

Hooks 另外必须：

- `useI18n` 取得 `t` 与 `locale`。
- 删除 `actionButtonClassName`。
- 导入共享 `Button`，行按钮改为 `variant="outline" size="sm" isLoading={pending}`。
- 每行 pending 精确传：`toggleMutation.isPending && toggleMutation.variables?.id === hook.id`；其它行保持可用。

不要实现搜索组件、URL mode、响应式表格、删除确认等其它条目。

## 文档与停止

- `lane-c-i18n.md` 登记八个 key 的英文、华文建议。
- 报告只列实际 diff；不得声称未运行的测试。
- 仅运行四文件 ESLint 和 `npm run typecheck`；不跑 Vitest/full gate/build/ST。
- 完成后输出文件清单与真实命令结果，立即停止。
