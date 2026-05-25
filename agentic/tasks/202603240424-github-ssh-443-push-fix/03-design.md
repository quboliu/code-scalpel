# 方案设计

## 候选方案对比

### 方案一：继续使用 `github.com:22`

优点：

- 无需修改本机配置

缺点：

- 已验证真实 push 会在写入阶段断开
- 不满足“确保链路走通”的目标

### 方案二：将 GitHub SSH 改走 `ssh.github.com:443`

优点：

- 保留 SSH 工作流与现有 remote URL
- 是 GitHub 官方提供的备用 SSH 通道
- 能绕开部分网络环境对 22 端口上传的不稳定影响

缺点：

- 需要补充 `~/.ssh/config`
- 需要建立 `ssh.github.com:443` 的主机指纹信任

### 方案三：改用 HTTPS remote

优点：

- 可能绕开 SSH 链路问题

缺点：

- 需要额外 PAT 或 credential helper
- 会改变当前仓库 remote 访问方式
- 不是最小改动

## 最终方案

采用方案二：配置 GitHub SSH 443 通道。

## 选择理由

- 最符合当前已验证的问题特征
- 对现有仓库 remote 改动最小
- 可在不改业务代码的前提下直接恢复推送能力

## 变更点清单

- 新增或更新 `~/.ssh/config` 中的 `Host github.com` 配置
- 建立 `ssh.github.com:443` 的主机指纹信任
- 验证 SSH、`ls-remote`、`push --dry-run`、真实 `push`

## 配置变更

计划写入如下核心配置：

```sshconfig
Host github.com
  HostName ssh.github.com
  Port 443
  User git
```

如验证中需要增强稳定性，可追加：

```sshconfig
  ServerAliveInterval 30
  ServerAliveCountMax 3
```

## 兼容性影响

- 会影响当前用户针对 `github.com` 的 SSH 访问路径
- 由于仍使用 `Host github.com`，仓库 remote URL 无需调整

## 回滚方案

- 删除或注释 `~/.ssh/config` 中新增的 `Host github.com` 配置
- 如有需要，从 `~/.ssh/known_hosts` 删除新增的 `ssh.github.com` 记录

## 验证方案

1. `ssh -T` 验证 443 通道认证
2. `git ls-remote origin` 验证读链路
3. `git push --dry-run -u ...` 验证预演写链路
4. `git push -u ...` 验证真实写链路
5. `git ls-remote --heads origin feat/studio-generation-workbench` 验证远端分支创建结果
