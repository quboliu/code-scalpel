# 设计方案

## 合并顺序

1. 先合并 `feat/ua-cards-louvain-containers`，因为它主要修改算法 lib 和 container 测试，冲突风险最低。
2. 再合并 `feat/ua-cards-file-explorer-active-search`，它修改 Sidebar、locale、CSS。
3. 最后合并 `feat/ua-cards-knowledge-panel-relations`，它修改 `CardsGraphView` 与 Sidebar，风险最高。

## 验证策略

- 每个 worker 分支先 rebase 最新 main 并跑对应聚焦测试。
- 主分支合并后跑跨切片聚焦测试。
- 跑完整前端测试和生产 build。
- 部署 3000 后做真实浏览器冒烟。

## 回滚

三个 worker 都是独立提交；若集成后出现问题，可按提交粒度 revert 对应分支提交，优先 revert 高风险 Knowledge 或 Files 提交。

