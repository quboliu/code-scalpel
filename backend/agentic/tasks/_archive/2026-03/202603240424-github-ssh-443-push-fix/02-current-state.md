# 现状分析

## 当前实现位置

- Git 远端配置来自仓库本地 `.git/config`
- SSH 客户端全局配置位于 `~/.ssh/config`
- 主机指纹信任位于 `~/.ssh/known_hosts`

## 关键路径

当前推送路径为：

1. 本地 Git 调用 `ssh git@github.com`
2. 连接 `github.com:22`
3. 远端进入 `git-receive-pack`
4. 上传 pack 数据
5. 等待远端 sideband 状态返回

## 已确认事实

- 当前分支为 `feat/studio-generation-workbench`
- 当前 `origin` 为 `git@github.com:quboliu/code-scalpel.git`
- 本机当前不存在 `~/.ssh/config`
- `~/.ssh/known_hosts` 已有 `github.com` 指纹记录，但没有确认过 `ssh.github.com:443`
- 远端目前不存在 `feat/studio-generation-workbench`
- `ssh -vT git@github.com` 能成功认证到 GitHub 用户 `quboliu`
- `git ls-remote origin` 能成功读取远端 refs
- `git push --dry-run -u origin feat/studio-generation-workbench` 可成功预演创建分支
- 真实 `git push` 在写入阶段被中断，错误为 `unexpected disconnect while reading sideband packet`

## 已知问题

- 22 端口链路对真实 push 不稳定
- 443 备用通道尚未建立主机指纹信任
- 当前分支尚未推送到远端

## 相关模块与配置

- `~/.ssh/config`
- `~/.ssh/known_hosts`
- 仓库 remote `origin`
- 本地分支 `feat/studio-generation-workbench`

## 上下游影响

- 若配置生效，后续所有通过 `github.com` 的 SSH Git 操作都会优先经由 `ssh.github.com:443`
- 若配置不当，可能影响当前用户对 GitHub 的 fetch/push 行为
