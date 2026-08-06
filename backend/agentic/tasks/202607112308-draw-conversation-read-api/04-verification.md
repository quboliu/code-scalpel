# 04 部署与验证

## 构建/单测/质量门
- store 变体测试（entity 过滤/跨用户/跨 surface）+ handler 三端点测试（401/400/404/200/重复删/跨 surface 不串面）全绿。
- `make gate` 绿（与 cheatsheet 任务同轮，coverage 45.6% ≥ floor 45%；OpenAPI 路由数 260→263 门禁通过）。

## 部署与端到端验证（真实 deployed endpoint）
1. 部署后未鉴权访问 list/get 均 401（路由存在且挂 auth，非 404）。
2. **写→读闭环实证**：真实走一轮 POST /draw-agent/chat（d2 生成，前端同款 conversation_id 语义）后——
   - `GET /draw-agent/conversations?limit=5`：列表包含该会话（has_spot_conv=True）；
   - `GET /draw-agent/conversations/:id`：回放 4 条消息，roles=[user, assistant, user, assistant]（含 tool_result 载体行），content 为 ContentBlock JSON 原样透传，首块 type=text。
3. ST smoke 4/4 绿（既有 draw 写路径无回归）。

## P 级观察点
- 新端点纯只读+owner 删除，未动写路径；上线后前端未接入前无流量，天然灰度。
- 监控：沿用 gin 访问日志/metrics；关注 404 率与列表 QPS（前端第二波接入后）。
- 回滚：git revert bec19d3^..0d6be3d 中对应 commit 即可，无数据迁移。

## 追加（2026-07-12 前端接入波抓获缺陷与修复）
- **ST N-1 抓获真缺陷**：draw 面会话头从未回填标题（Cody 入口有 UpsertConversationHead，draw 入口没有；历史上无列表 UI 无人发现）——列表全是空标题，切换器只能显示「未命名会话」。
- 根治：`DrawChatParams.TitleHint`（取用户原始消息，不用拼装后的 grounded query 防标题污染）+ `RunDrawChat` 镜像 Cody 调 `UpsertConversationHead`（仅空标题回填，多轮安全，失败不阻断生成）。
- 复验：重建部署后 N-1 绿（18.3s）；make gate 复跑绿；ST smoke 4/4。
