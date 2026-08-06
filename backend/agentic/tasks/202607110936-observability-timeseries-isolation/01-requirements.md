# 01 需求（S 级）— Monitor 时序数据隔离

Golden Path 体检（task 202607110846）登记遗留：新注册账号打开 Monitor 概览能看到全站
Tokens (14d) 159.1M 与吞吐图。取证：/observability/timeseries 的 4 个查询
（agent_sessions/jobs/routine_runs/generation_runs）只按时间过滤、完全不收 userID——
而 overview/agent 端点均有 Visible(userID) 过滤，timeseries 是唯一漏网。属多账号语义
下的隐私缺陷。验收：新号 tokens/sessions 归零、admin 保留自有数据、隔离钉进单测。
