# 方案设计

## 候选方案

### 方案 A：保留旧 tag，只新增 `v1.0.0`

优点：不改历史 tag，风险最低。

缺点：旧 `v1.x` tag 与新 `v1.0.0` 语义冲突，未来查看版本历史时容易误解。

### 方案 B：删除旧 tag，只保留 `v1.0.0`

优点：版本空间干净。

缺点：丢失早期里程碑信息，不利于后续追溯。

### 方案 C：旧 tag 重命名为 `v0.x.y`，当前 `main` 创建 `v1.0.0`

优点：保留历史里程碑，释放 `v1.x` 命名空间，符合 SemVer 演进语义。

缺点：需要重写远端 tag。虽然本项目私有且无外部依赖，仍需记录映射和验证远端一致性。

## 最终方案

采用方案 C。

映射如下：

| 旧 tag | 新 tag | 说明 |
| --- | --- | --- |
| `v1.0` | `v0.1.0` | 早期开发里程碑 |
| `v1.1.0-p1` | `v0.2.1` | 早期 P1 验收里程碑 |
| `v1.2.0-mvp` | `v0.3.0` | 早期 MVP 里程碑 |
| `v1.3.0` | `v0.4.0` | 早期 polyglot worker 里程碑 |
| `v1.3.1` | `v0.4.1` | 早期 graph-files-only 修复里程碑 |
| `v19-volume-perspective` | `milestone/homepage-volume-perspective` | 设计里程碑，不作为正式版本 |

当前 `main` 提交 `0000acfdd033213f216e730dac079096b2edd7aa` 创建 `v1.0.0`。从 `v1.0.0` 创建 `release/1.x`。

## 实施切片

1. 记录重排前快照：本地 tag、远端 tag、旧 tag 到提交哈希映射。
2. 在旧提交上创建新 tag。
3. 删除本地旧 tag。
4. 创建 `v1.0.0`。
5. 创建 `release/1.x`。
6. 删除远端旧 tag。
7. 推送新 tag 与 `release/1.x`。
8. 验证本地与远端引用状态。

## 变更点

- Git tag 变更。
- 新增远端分支 `release/1.x`。
- 不改业务代码或配置文件。

## 兼容性

由于项目为私有开发期、没有外部使用者，旧 tag 重写的协作风险可控。操作后，团队内部应统一使用新 tag 名称。

## 回滚方案

如果需要恢复旧 tag，可按 `02-current-state.md` 中记录的提交哈希重建：

```bash
git tag -a v1.0 b703552fb85bee39293ec86ed0f017866d640def -m "v1.0"
git tag -a v1.1.0-p1 0a7384a4cde5b7c8d8ff3bc15a5365bb4c7741dd -m "v1.1.0-p1"
git tag -a v1.2.0-mvp 1ec09cfce8ba16b7a2206fe2170c871043d2de8c -m "v1.2.0-mvp"
git tag -a v1.3.0 fc27eab70fe8cbe4e06d32aa4022848b63c02c1d -m "v1.3.0"
git tag -a v1.3.1 8120da863082ffed485e6857c93e08f35835bf1b -m "v1.3.1"
git tag v19-volume-perspective 66d4a589f77ac7d38ff7328cee8a514bd989ab0e
git push origin v1.0 v1.1.0-p1 v1.2.0-mvp v1.3.0 v1.3.1 v19-volume-perspective
```

如需完全撤回本次新语义，也可删除新 tag 与 `release/1.x`。

## 灰度/分批发布建议

本次不涉及线上服务发布。对于 Git 引用，采用“先本地重排并验证，再一次性推送远端”的方式，避免远端长时间处于半迁移状态。

## 监控观察点

- `git ls-remote --tags origin` 是否显示新 tag，且不显示旧远端 tag。
- `git ls-remote --heads origin release/1.x` 是否存在。
- GitHub Releases 或 CI/CD 如使用旧 tag，需要在重排后手工确认没有残留引用。

## 验证方案

- 查询本地 tag 列表。
- 查询远端 tag 列表。
- 验证 `v1.0.0` 与 `release/1.x` 指向同一提交。
- 验证旧正式 tag 在本地与远端均不再存在。
