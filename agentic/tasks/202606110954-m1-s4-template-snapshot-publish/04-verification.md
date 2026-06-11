# 04 验证记录

## 1. 构建

- 命令：`GOCACHE=/tmp/go-build go build ./...`
- 结果：通过。

## 2. 指定包测试

- 首次命令：`go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramparadigm/... ./pkg/api/doccreation/... ./pkg/api/market/...`
- 结果：失败，原因是当前沙箱无法写 `/home/quboliu/.cache/go-build`，未进入代码测试。

- 复跑命令：`GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramparadigm/... ./pkg/api/doccreation/... ./pkg/api/market/...`
- 结果：通过。

## 3. 串联验证

- 命令：`GOCACHE=/tmp/go-build go build ./... && GOCACHE=/tmp/go-build go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramparadigm/... ./pkg/api/doccreation/... ./pkg/api/market/...`
- 结果：通过，四个测试包均 ok。

## 4. 额外验证

- 命令：`GOCACHE=/tmp/go-build go test ./pkg/composerctx/...`
- 原因：本次为 @ 引用解析补了发布帧读取逻辑。
- 结果：通过。

## 5. 结论

构建、指定包测试和额外 resolver 测试均已实际执行并通过。未执行 git/docker 命令。
