# 验证记录

## 测试定位

命令：

```bash
rg -n "RunPlanWebSearch|DiscoverPlanProjects|validatePublicHTTPURL" pkg/api/doccreation/*test.go
```

结果：通过。web search、project discovery 与 URL guard 服务测试均位于 `pkg/api/doccreation/service_web_test.go`。

## 格式化

命令：

```bash
gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_web_test.go
```

结果：通过。

## 单包测试

命令：

```bash
go test -count=1 ./pkg/api/doccreation
```

结果：通过。

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/doccreation	0.100s
```

## API / Agent 回归测试

命令：

```bash
go test -count=1 ./pkg/api/... ./pkg/agent/...
```

结果：通过。

## 构建验证

命令：

```bash
go build ./cmd/server
```

结果：通过。构建产物 `server` 已删除。

## 空白检查

命令：

```bash
git diff --check
```

结果：通过，无空白错误。

## 结构检查

命令：

```bash
wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_dlp_test.go pkg/api/doccreation/service_web_test.go
```

结果：

```text
2013 pkg/api/doccreation/service_test.go
75   pkg/api/doccreation/service_dlp_test.go
183  pkg/api/doccreation/service_web_test.go
```

`service_test.go` 不再包含 web search、project discovery 与 URL guard 服务测试。
