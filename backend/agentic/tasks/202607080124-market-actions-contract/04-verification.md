# 验证

- `go test ./pkg/api/market`：通过。
- `docker compose -f deployments/docker-compose.yml build server`：通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps --force-recreate server`：通过。
- `docker compose -f deployments/docker-compose.yml ps server`：`codescalpel-server` healthy。
- `curl http://127.0.0.1:8080/health`：healthy。
- 真实 edge API `http://192.168.67.3:8000/api/v1/market/assets?type=doc&page_size=1`：登录后返回 `actions=["view","fork"]`、`capabilities=["versioned","has_published_snapshot"]`。

## 失败与修正

- 第一次测试失败：空 capabilities 响应为非 nil 空数组，断言 helper 将空 varargs 视作 nil。
- 修正：断言 helper 改为按长度和值逐项比较，不区分 nil/empty，仅检查对外契约值。
- 当前部署库里 `diagram_paradigm` Market 资产数为 0，因此图范式按钮只能由测试库与 e2e fixture gap 机制覆盖，真实部署端本轮验证到 doc/skill 字段形状。
