# 修改说明

## 改了什么
- 新增本次 Git 推送故障排障文档。
- 更新 `.gitignore`，屏蔽 `bin/`、`cli`、`mcp`、`.next/`、`web/app/tsconfig.tsbuildinfo` 等构建或临时产物。
- 重写未发布的 17 个本地提交历史，从中移除 `mcp` 二进制产物。
- 将 `bin/*` 与 `cli` 从当前分支索引中移除，但保留本地文件。

## 为什么这么改
- `mcp` 是待推送历史中唯一明显的大型二进制构建产物，会放大长连接上传时的失败概率。
- `bin/*`、`cli` 属于可再生构建产物，不应继续由 Git 跟踪。
- `.next/` 与 `web/app/tsconfig.tsbuildinfo` 属于前端临时文件，应通过忽略规则阻止误提交。

## 改动了哪些文件
- `.gitignore`
- `docs/change/202603201945-git-push-disconnect-recovery/01-requirements.md`
- `docs/change/202603201945-git-push-disconnect-recovery/02-current-state.md`
- `docs/change/202603201945-git-push-disconnect-recovery/03-design.md`
- `docs/change/202603201945-git-push-disconnect-recovery/04-verification.md`
- `docs/change/202603201945-git-push-disconnect-recovery/05-change-summary.md`
- `docs/change/202603201945-git-push-disconnect-recovery/06-closure.md`

## 是否有配置变更/接口变更/数据变更
- 无业务接口变更。
- 无数据库或表结构变更。
- 有 Git 跟踪文件集合变更与本地仓库历史整理。

## 是否需要回滚预案
- 需要。
- 若需恢复整理前历史，可回到备份分支或备份标签。

## 已知限制
- 已发布到远端历史中的旧二进制文件尚未清理，本次仅处理未发布提交与当前分支跟踪状态。
- 若后续要彻底缩减整个仓库历史体积，需要单独规划远端历史清理和协作迁移。
