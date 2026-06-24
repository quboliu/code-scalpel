# 02 现状分析

## 当前实现位置

- 内容 API：`pkg/api/files/service.go` 的 `GetContent`。
- 返回 DTO：`pkg/api/files/dto.go` 的 `FileContentResponse`。
- zip 内容读取：`pkg/api/files/service.go` 的 `readZipFile` 和 `isBinaryContent`。
- Docker Compose：`deployments/docker-compose.yml` 的 `server` 服务。

## 关键路径

1. `GetContent` 校验项目权限和文件路径。
2. `getProjectArchive` 获取 zip archive cache。
3. `GetContent` 通过 zip entry index 打开 zip 内文件。
4. `readZipFile` 最多读取 `maxPreviewBytes`，用 `isBinaryContent` 判断是否二进制。
5. `FileContentResponse` 返回 `Content`、`Encoding`、`Extension`、`IsBinary` 等字段。
6. 前端根据 `is_binary` 决定显示二进制占位或 MonacoViewer。

## 已知问题

`.class` 文件包含二进制字节，当前逻辑会返回 base64 内容、`Encoding=base64`、`IsBinary=true`。前端因此只显示二进制占位，无法看到 Java 源码预览。

## 上下游影响

- 上游：zip archive cache 和 S3 下载路径不需要改变。
- 当前 API：只新增字段，不破坏既有字段语义。
- 前端：无需改动即可根据 `Extension=".java"` 做 Java 高亮。
- 内部 agent 文件读取：`GetContentByProjectID` 会复用 contentCache；若内容 API 已缓存反编译结果，内部读取可能拿到 Java 文本，这是可接受的增强。

## 当前缺口

- 没有 JVM/CFR 运行环境；server runtime 是 distroless Go 镜像，不适合进程内反编译。
- 没有 sidecar URL 配置。
- 没有针对 `.class` 反编译成功和失败 fallback 的测试。
