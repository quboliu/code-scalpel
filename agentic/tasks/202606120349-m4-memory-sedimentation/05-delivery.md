# 交付总结：M4 记忆一等化与沉淀机制

**状态：已闭环**

## 交付
- pkg/memory：PG 双 scope 记忆（向量优先/关键词回退/confirmed 置顶/HNSW），JSON 双存储退役 + 幂等导入
- pkg/events：持久事件日志 + NOTIFY + 游标 SKIP LOCKED 消费（可重放），四发布点接线
- pkg/scripts + pkg/hooks：白名单动作配方资产（零 RCE）+ hook 分发（owner 身份、风暴防护）+ CRUD API
- 流水线结论自动入项目记忆；lexicon_refresh / health_digest 预制例程；/tack/memory 与 /tack/hooks 管理页

## 实施
codex（gpt-5.5 xhigh）三趟全部实施；Claude 写 ADR 0022、切片规划、live 验收编排与全部部署。

## 遗留 follow-up
- asset.published 事件缺 project_id 时仅落日志不入队（类型化 payload 待补）
- 旧 JSON 记忆导入归属沿用原文件夹 userID（含历史 "global" 伪用户），归属清洗待评估
- 事件总线与既有直连触发链的收敛评估（M4 刻意并行不替换）

M4 关闭。主线剩 M5 评估镜头库 + 散件打磨池；M3/M6/M8 冻结待令。
