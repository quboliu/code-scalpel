# 验证记录

## 测试定位

命令：

```bash
rg -n "ListSourceDocuments|seedSourceDocument" pkg/api/doccreation/*test.go
```

结果：通过。源 Document 选择器服务测试与专用 seed helper 均位于 `pkg/api/doccreation/service_sources_test.go`。

## 格式化

命令：

```bash
gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_sources_test.go
```

结果：通过。

## 单包测试

首次命令：

```bash
go test -count=1 ./pkg/api/doccreation
```

结果：失败。原因是测试移动后 `service_test.go` 残留未使用的 `time` import。

处理：删除未使用 import 后重跑。

```bash
go test -count=1 ./pkg/api/doccreation
```

结果：通过。

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/doccreation	0.092s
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
wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_sources_test.go pkg/api/doccreation/service_dlp_test.go pkg/api/doccreation/service_web_test.go
```

结果：

```text
1926 pkg/api/doccreation/service_test.go
99   pkg/api/doccreation/service_sources_test.go
75   pkg/api/doccreation/service_dlp_test.go
183  pkg/api/doccreation/service_web_test.go
```

`service_test.go` 不再包含源 Document 选择器服务测试和专用 seed helper。
