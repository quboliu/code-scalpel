# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | subagent(Explore, sonnet) 资产模型盘点 | ADR 事实底座 | 成功（首派被用户中断补充原则后重派） |
| 2 | subagent(Explore, sonnet) M7 取证（后台） | 并行支线 | 成功，落盘 202606110846-m7-layout-recon |
| 3 | Write ADR 0019 + commit/push | 设计定稿 | 成功，用户拍板 accepted |
| 4 | git worktree add ../code-scalpel-m1 | 实施 worktree | 成功 |
| 5 | subagent(opus) S1 | 平台账户+迁移框架 | 成功（130 工具调用） |
| 6 | codex exec ×2 并行（S2/S3） | Document 直挂 / DiagramSet 重建 | 成功，均如实报边界外 build 未闭环 |
| 7 | 主会话粘合（studio/旧迁移/夹具）+ 全量 build/test | 集成 | 全绿，三笔提交 |
| 8 | codex exec S4 → S5 → S6 → S7（串行） | 范式快照/fork 统一/pkg assets/前端 | 全部成功，各自全量验证 |
| 9 | go test ./...（worktree 全量）+ merge --ff-only + push | 合 main | 49 包 ok |
| 10 | compose up -d --build --no-deps server worker generation-worker frontend | 部署（不备份，原地迁移） | server 崩溃循环——step03 断言拦截 |
| 11 | psql 查问题行 + 读 step03 代码 | 证据定位根因（AutoMigrate default 预填） | 确认 |
| 12 | 修 step03/04 防重条件 + 测试改写 + commit + 重建 server | 第一次修复 | step05 又拦（HasColumn 早退） |
| 13 | psql 手工复现 UPDATE + 日志行号定位 | 第二根因证据 | 确认早退守卫 |
| 14 | 修 step05 早退 + 核查全部 HasColumn + commit + 重建 server | 第二次修复 | server healthy，六步落账 |
| 15 | psql 不变式六连查 | 迁移结果核验 | 全部成立 |
| 16 | curl market 计数 / fork 两次 / 范式状态 + DELETE 冒烟产物 | API 冒烟 | 全过，fork 幂等精确报错 |
| 17 | frontend-verify（market/diagram-sets/doc-collections） | 前端门禁 | console error 0，截图正常 |
