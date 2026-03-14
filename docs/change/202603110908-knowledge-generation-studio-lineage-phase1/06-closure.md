# 202603110323-knowledge-generation-studio-lineage-phase1 闭环说明

## 需求是否完成

已完成本期最小可用范围。

完成内容：

- 独立 lineage API
- Studio lineage 可视化与版本跳转
- 文档、设计、验证记录补齐

## 验收项是否逐条满足

1. 授权用户可通过 API 获取某个 artifact 的 lineage 数据。
   - 实现完成
   - 已通过 Go 编译验证
2. lineage 返回结果按 revision 顺序可读，且包含 root artifact 与当前 artifact。
   - 实现完成
   - 后端通过递归 lineage 查询按版本顺序返回
3. Studio 能直接展示 selected artifact 的 lineage，并标明当前所处版本。
   - 实现完成
   - 已通过前端生产构建验证
4. 用户点击 lineage 中其他版本后，可切换到对应 artifact 并继续查看 content/report/activity。
   - 实现完成
   - 已通过 lineage API、content/report/feedback 联动 smoke 间接验证
   - Studio 路由已返回 `200`
   - 浏览器点击级验证仍建议补做
5. 现有 artifact 列表、feedback、revision、download、report、workflow 展示不回退。
   - 构建层面未发现回归
   - Go 测试、前端 build、artifact 联动 API smoke 均通过

## 验证证据

- `PATH=/usr/local/go/bin:$PATH /usr/local/go/bin/go test -buildvcs=false ./...` 通过
- `npm --prefix web/app run build` 通过
- `docker compose -f deployments/docker-compose.yml up -d ...` 恢复本地依赖服务
- `docker restart codescalpel-server codescalpel-generation-worker` 后服务恢复
- `POST /api/v1/auth/login` 成功
- `GET /api/v1/artifacts/e700de54-831d-4f98-ae77-275c4edec1fe/lineage` 成功返回 root+child 共 2 个版本
- `GET /api/v1/artifacts/:id/content`、`/report`、`/feedback` 抽样成功
- `/projects/1a260ad5-d9cf-4da3-bd17-1e792009d7e2/studio` 返回 HTTP `200`

## 遗留问题

- 浏览器点击级 smoke 尚未完成
- 线性 lineage 假设仍未扩展到分叉树
- 若未来 artifact 数量和链路规模继续增长，可考虑加入 root id 或 lineage id 以进一步优化查询

## 上线建议/是否可发布

代码层面可以认为已完成本期最小闭环，并可进入下一轮联调或合并。

建议发布前补充：

1. Studio 人工点击验证
2. 如有条件，补一条自动化 E2E 验证

## 后续待办

- 若产品继续推进，可进入 phase2：
  - lineage diff
  - branch-aware lineage
  - lineage 与 feedback/workflow 联合过滤
