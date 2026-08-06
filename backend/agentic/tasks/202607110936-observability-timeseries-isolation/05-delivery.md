# 05 交付（闭环）

- Timeseries(ctx, userID, days)：sessions/routine_runs 按 user_id 过滤；jobs/generation_runs
  join projects 走 assets Visible scope（owner 或 public，与 overview 语义对齐）；handler 取 userID。
- timeseries_test 补数据隔离钉子（他人 100k tokens 会话/他人 private 项目任务必须排除）。
- 前端 Session success 0/0 显示 —（中性），不再渲染橙色 0%。
- 运行时验收：新号 tokens 159.1M→0、sessions→0（jobs 121 为 public 项目任务，符合可见性
  语义）；admin 保留 140.8M（且不再看到其他账号会话）；浏览器新号 Monitor KPI = 0 / —。
- Worker pools「离线」为 Prometheus 指标缺失（admin 同样显示），属观测配置问题，另行登记。
- make gate 绿。
