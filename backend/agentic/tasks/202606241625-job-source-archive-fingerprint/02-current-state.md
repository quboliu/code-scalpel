# 现状分析

## 当前实现位置

- `pkg/api/job/service.go`
  - import `pkg/storage/s3`。
  - `Service` 持有 `s3 *s3.Client`。
  - `Create` 在 zip upload 项目且 S3 client 非 nil 时调用 `currentSourceFingerprint`。
  - `currentSourceFingerprint` 内部调用 `s3.GenerateProjectSourcePath(projectID.String())` 和 `s.s3.StatObject`，再把 ETag/size 拼成 fingerprint。
- `pkg/api/router.go`
  - composition root 中调用 `job.NewService(r.db, r.s3Client)`。
- `pkg/api/job`
  - 当前没有 service 单元测试。

## 关键路径

1. Handler 解析 `/projects/{id}/analyze` 请求。
2. `Service.Create` 验证项目存在、用户是 owner、没有同语言 active job。
3. 如果项目来源是 zip upload 且有 S3 client，读取当前源码包 fingerprint。
4. 未 force 时，用当前 fingerprint 与最新成功 job 的 `CommitHash` 对比。
5. 相同则返回 `SourceUnchangedError`；不同则创建 pending job 并写入 `CommitHash`。
6. 创建成功后通过 `queue.NotifyJobReady` 唤醒 worker。该通知失败只 warn，不影响创建结果。

## 已知问题

- job Service Interface 太宽：业务逻辑需要的是 source archive fingerprint，而不是完整对象存储 adapter。
- object key 规则和 ETag/size 拼接规则散在 service 内部，测试难以用 fake 覆盖。
- 当前没有测试锁住 source unchanged 行为，后续重构容易误改 force 语义。

## 上下游影响

- Router 需要改为传入 S3 source archive adapter。
- Handler 不需要变化。
- S3 client 不需要变化。
- Worker 不需要变化，仍读取 job 表。
- SQLite 测试会触发 `pg_notify` warn，但不会失败；测试可直接断言 job 表结果。

## 结论

这是一个适合收口为深 Module 的切片：source archive fingerprint reader 把对象存储 key、metadata 和 fallback 规则藏在 adapter 内，job Service 只消费一个小 Interface。删除这个 Module 会让 S3 metadata 规则重新出现在 `Create` 调用路径里，因此它能提供 locality 和 test leverage。
