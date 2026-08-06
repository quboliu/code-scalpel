# 需求分析

## 背景

本轮按用户要求以 worktree + subagent 并行推进 Cards 视图 UA 对标能力。三个 worker 分别完成 Louvain container fallback、文件浏览器 active/search、Knowledge 面板关系展示。

## 目标

- 将三个 worker 分支安全合并回 `main`。
- 解决或确认无冲突。
- 跑聚焦测试、完整前端测试、生产 build。
- 部署 3000，并用真实浏览器验证关键功能。

## 非目标

- 不在集成阶段追加新的产品功能。
- 不修改四个历史无关脏文件。
- 不清理已有长期 worktree，只清理本轮新建 worktree。

## 验收标准

- 三个 worker 提交均进入 `main`。
- `npm run test` 和 `npm run build` 通过。
- 3000 部署最新整合版。
- Live 冒烟覆盖 Filter、Files、Knowledge，console error 为 0。

