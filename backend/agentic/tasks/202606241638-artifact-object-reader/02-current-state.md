# 现状分析

## 当前实现位置

- `pkg/api/artifact/service.go`
  - `Service` 同时持有 `*generation.Service` 和 `*s3.Client`。
  - `DownloadArtifact` 中直接判断 `artifact.ObjectKey`，调用 `s.s3.Download(ctx, artifact.ObjectKey)`，再在 API service 内 `defer reader.Close()` 和 `io.ReadAll(reader)`。
- `pkg/api/router.go`
  - 直接将 `r.s3Client` 作为 `artifact.NewService` 第三个参数传入。
- `pkg/api/artifact/service_m2_test.go`
  - 已覆盖 lexicon、artifact run、product status、rerun 等 M2 行为。
  - 现有测试库没有 `generation_artifacts` 表，也没有覆盖 `DownloadArtifact` 的 object-key 路径。

## 关键路径

1. HTTP handler 解析 artifact id。
2. `artifact.Service.DownloadArtifact(ctx, artifactID, userID)` 调用 `GetArtifact` 做权限校验。
3. service 根据 artifact 类型生成 filename / content type。
4. 若 inline content 非空，直接返回 inline bytes。
5. 若 object key 非空，直接调用 S3 client 下载对象流并读入内存。

## 已知问题

- API service 暴露了过细的 object store 细节：下载流、关闭、`io.ReadAll` 都在 service 内。
- 单测要覆盖 object-key 路径时必须构造或替换具体 S3 client，不利于轻量回归测试。
- `pkg/api/artifact/service.go` 同时承担业务规则和基础设施适配职责。

## 上下游影响

- 上游：router 负责组装 artifact service。
- 下游：HTTP 下载 endpoint 依赖 `DownloadArtifact` 的 filename、content type 和 body。
- 存储层：S3 client 的真实下载行为应保留在 adapter 内，不应泄露给 artifact service。

## 可保留点

- `GraphLayoutStatusProvider` 已经是接口化依赖，暂不需要改。
- `TrackRerunner` 已经是接口化依赖，暂不需要改。
- `generationService` concrete 依赖可作为后续单独切片处理。
