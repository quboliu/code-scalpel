# follow-ups

## UA 参考源码更新

- 先把 `/home/quboliu/WorkSpace/Test/Understand-Anything` 更新到 GitHub 当前最新版本。
- 更新后记录具体 commit hash，避免后续“参考源码”口径漂移。

## Drill in 返回能力调研

- 基于最新版 UA 源码确认：点击节点进入下一层或节点详情后，是否已有返回上一层 / 上一节点能力。
- 已从当前本地源码初步看到 `NodeInfo.tsx` / `store.ts` 存在节点历史和返回节点能力，但还需要基于最新源码重新核查。
- 如果 UA 没有完整 drill-in 返回能力，Cards 视图必须补：至少支持返回上一个图谱层级、返回上一个选中节点，并在 UI 中给出清晰入口。

## 后续执行建议

- 可拆两个 sub-agent：
  - `ua-source-refresh-agent`：只负责更新 UA 参考仓库并输出 commit / 变更摘要。
  - `ua-drillback-review-agent`：只负责从最新版 UA 源码审查 drill-in 返回能力和 Cards 适配建议。
