# 执行单：M7（方案见 ADR 0021，本文不重复）

worktree `../code-scalpel-m7`，分支 `feat/m7-map-layout`。实施全部派 codex，Claude 只规划/审查/验收。两趟派发：

| 趟 | 内容 | 验证门禁 |
| --- | --- | --- |
| P1 | S1 pkg/graph/layout 分层确定性算法；S2 持久化+触发+版本键+社区对聚合表 | 合成图单测（确定性/平局/规模基准）；build/test 全量 |
| P2 | S3 API 扩展+前端消费+三级语义缩放+分类定形边；S4 增量局部重排 | tsc+build；同仓两次分析坐标一致 |
| P3 | S5 perf 验证（114 万节点 live 实跑对照预算 + 帧率闸门实测） | perf 报告；闸门决定渲染档位 |

呈现库从第一档（React Flow 复用）起步，闸门数据说话。
