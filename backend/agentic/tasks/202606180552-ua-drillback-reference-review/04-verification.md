# 04 验证记录

## UA 仓库更新验证

- `ua-source-refresh-agent` 确认 `/home/quboliu/WorkSpace/Test/Understand-Anything` 在 `main` 分支。
- 更新前 HEAD：`470cc01dc5f9236a93eb704afdd479cd5db79710`
- 更新后 HEAD：`f6a4fa36ccaf5b7edbc50d2006ee07beaf488c5e`
- 本地 `main` 与 `origin/main` 一致，工作区干净。

## symlink 验证

- 创建 `agentic/references/understand-anything` 指向 `/home/quboliu/WorkSpace/Test/Understand-Anything`。
- `git -C agentic/references/understand-anything rev-parse HEAD` 返回 `f6a4fa36ccaf5b7edbc50d2006ee07beaf488c5e`。
- 可从主仓库路径读取 UA 源码，例如 `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/Breadcrumb.tsx`。
- `agentic/references/.gitignore` 已忽略 symlink，避免提交本机绝对路径链接。

## 返回能力核查

- `ua-drillback-review-agent` 基于最新版源码只读核查。
- 结论：UA 有上一节点 / 上一选中对象历史；没有通用上一 drill-in 层历史栈。
- 证据已写入 `02-current-state.md`。
