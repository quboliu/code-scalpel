# 验证说明

## 构建与仓库验证
- 已创建本地备份分支：`backup/202603201945-pre-push-recovery`
- 已创建本地备份标签：`backup-202603201945-pre-push`
- `ssh -T git@github.com` 成功，说明 SSH 密钥与权限正常。
- `git ls-remote origin` 成功，说明仓库读操作正常。

## 推送链路验证
- 使用 SSH 对 `origin` 执行 `git push --verbose origin main` 时，失败于 pack 发送阶段，报错为：
  - `Read from remote host github.com: Connection reset by peer`
  - `send-pack: unexpected disconnect while reading sideband packet`
- 使用 HTTPS 直推仓库地址时，同样在 `git-receive-pack` 期间收到 `curl 55 Recv failure: Connection reset by peer`。
- 结论：问题不局限于 SSH 认证，而是发生在大包上传阶段。

## 二进制剔除验证
- 已对未发布提交范围 `origin/main..HEAD` 执行历史改写，移除 `mcp`。
- 复核 `git rev-list --objects origin/main..main` 后，`mcp` 已不在待推送新增对象中。
- 当前待推送较大对象仅剩 `example/gin-v1.10.0.zip`，约 214KB。
- 已从当前索引中移除：
  - `bin/code-scalpel`
  - `bin/server`
  - `bin/worker`
  - `bin/worker-go`
  - `bin/worker-java`
  - `cli`

## 当前状态
- 已完成历史整理与忽略规则补充。
- 已执行 `git push --verbose origin main`，推送成功。
- 结果：`main` 已从 `10c5a04` 快进到 `7560579`，本地跟踪分支 `origin/main` 已更新。
