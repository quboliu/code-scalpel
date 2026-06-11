# 执行单：M2（方案见 ADR 0020，本文不重复）

worktree `../code-scalpel-m2`，分支 `feat/m2-artifact-lexicon`。实施全部派 codex（gpt-5.5 xhigh），Claude 只规划/审查/验收。两趟派发：

| 趟 | 内容 | 验证门禁 |
| --- | --- | --- |
| P1 | S1 编排器+artifact_runs+job types+触发接缝；S2 enrichment 轨；S3 lexicon 两段式+存储 | go build/test 全量；幂等/隔离/批量断言齐备 |
| P2 | S4 导出+API+前端术语册入口；S5 文/表轨接线；S6 dogfooding 本仓库 | tsc+next build；live 四轨产出；术语册交用户过目 |

三高要求与铁律全部写入 codex prompt；每趟 Claude 审 diff 后 commit。
