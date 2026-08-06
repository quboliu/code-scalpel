# 验证记录

## 测试定位

命令：

```bash
rg -n "CommentThreadsRespect|CollaboratorReadAndEditRoles|CollaboratorManagementOwnerOnly" pkg/api/doccreation/*test.go
```

结果：通过。collaborator / comment 权限服务测试均位于 `pkg/api/doccreation/service_collaborators_test.go`。

## 格式化

命令：

```bash
gofmt -w pkg/api/doccreation/service_test.go pkg/api/doccreation/service_collaborators_test.go
```

结果：通过。

## 单包测试

命令：

```bash
go test -count=1 ./pkg/api/doccreation
```

结果：通过。

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/doccreation	0.109s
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
wc -l pkg/api/doccreation/service_test.go pkg/api/doccreation/service_collaborators_test.go pkg/api/doccreation/service_sources_test.go pkg/api/doccreation/service_dlp_test.go pkg/api/doccreation/service_web_test.go
```

结果：

```text
1804 pkg/api/doccreation/service_test.go
132  pkg/api/doccreation/service_collaborators_test.go
99   pkg/api/doccreation/service_sources_test.go
75   pkg/api/doccreation/service_dlp_test.go
183  pkg/api/doccreation/service_web_test.go
```

`service_test.go` 不再包含 collaborator / comment 权限服务测试。
