# 验证

## 静态验证

- `gofmt -w pkg/assets/descriptor.go pkg/assets/descriptor_test.go pkg/api/market/dto.go pkg/api/market/service.go pkg/api/market/handler.go pkg/api/market/service_test.go`
- `go test ./pkg/assets`
- `go test ./pkg/api/market`
- `go test ./pkg/assets ./pkg/api/market`
- 真实 edge API 首轮暴露：空 `capabilities` 经 nil slice 编码为 JSON `null`，不符合 TODO-005 的数组合同。
- 修复后新增响应层回归测试：`TestMarketResponseEncodesEmptyCapabilitySlicesAsArrays`。
- 修复后重跑 `go test ./pkg/assets ./pkg/api/market` 通过。

## 覆盖点

- `pkg/assets` 覆盖默认 descriptor、未知 kind fail-closed、Registry 返回防御性副本。
- `pkg/api/market` 覆盖 Market 响应通过注入的 `assets.Registry` 生成 `actions/capabilities`，避免继续依赖 Market 私有 kind switch。
- Market 外部 JSON 字段保持 TODO-005 合同：`actions` 与 `capabilities` 仍为字符串数组。

## 待部署验证

提交前已完成：

- `git diff --check`
- 后端容器重建并只重启 `server`
- 真实 edge API 登录后请求 `/api/v1/market/assets?type=doc&page_size=1`，确认 `actions=["view","fork"]`、`capabilities=["versioned","has_published_snapshot"]`
- 真实 edge API 登录后请求 `/api/v1/market/assets?type=skill&page_size=1`，确认空 `capabilities` 返回 `[]` 而不是 `null`
- 真实 edge API 登录后请求 `/api/v1/market/assets?page_size=30`，确认 29 个 item 的 `actions/capabilities` 全部为数组
