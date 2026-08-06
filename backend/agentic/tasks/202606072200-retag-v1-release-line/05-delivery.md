# 交付总结

本任务已完成版本重排：旧开发期 tag 已迁移为 `v0.x.y`，非正式设计 tag 已迁移为 `milestone/homepage-volume-perspective`，当前 `main` 已作为 `v1.0.0` 正式版本，且已从同一提交创建 `release/1.x` 维护分支。

## 已完成

- `v1.0` 迁移为 `v0.1.0`。
- `v1.1.0-p1` 迁移为 `v0.2.1`。
- `v1.2.0-mvp` 迁移为 `v0.3.0`。
- `v1.3.0` 迁移为 `v0.4.0`。
- `v1.3.1` 迁移为 `v0.4.1`。
- `v19-volume-perspective` 迁移为 `milestone/homepage-volume-perspective`。
- 当前 `main` 提交 `0000acfdd033213f216e730dac079096b2edd7aa` 已打 tag `v1.0.0`。
- `release/1.x` 已创建并推送，指向 `v1.0.0` 同一提交。
- 本地 `release/1.x` 已设置跟踪 `origin/release/1.x`。
- 远端旧 tag `v1.0`、`v1.3.0`、`v1.3.1` 已删除。
- 远端新 tag 与分支均已验证存在。

## 未做事项

- 未修改业务代码。
- 未修改源码内运行时版本常量或前端 `package.json` 版本字段。
- 未删除 `backup-202603201945-pre-push`。

## 后续管理规则

- `release/1.x`：只接受 `v1` 兼容修复，补丁发布使用 `v1.0.1`、`v1.0.2` 等 tag。
- `main`：用于后续 `v2.0.0` 开发。
- 从 `release/1.x` 产生的关键修复，需要同步到 `main` 时使用 `git cherry-pick -x <commit>`，保留来源。
- 从现在起，正式发布 tag 应视为不可变，不再重写。

## 闭环结论

版本命名空间已整理完成：历史开发期归入 `v0`，当前正式基线为 `v1.0.0`，维护线为 `release/1.x`，后续 `main` 可进入 `v2` 开发。
