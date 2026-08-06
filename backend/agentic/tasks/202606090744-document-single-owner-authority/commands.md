# commands.md

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Explore subagent | Document 两级 owner 基线 | 成功，7 节报告 |
| 2 | psql 查 created_by≠collection.owner 行数 | 复核 invariant | 0（47 docs），collaborator 表空 |
| 3 | grep document 鉴权站点 | 定位 created_by 参与的 auth 子句 | 8+ 处分类 |
| 4 | Read publish_service.go/findOwnedDocument | 复核双查逻辑 | 确认良性一致去规范化 |
| 5 | codex exec grill（3 次）| 拟独立评审 ②a/②b/① | 均因 shell footgun(自杀 pkill/空 prompt) 失败，弃用 |
| - | 结论 | go/no-go | no-go：两级 owner 良性非 bug，大改高风险低回报 |
