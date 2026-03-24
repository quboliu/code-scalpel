# 需求分析

## 需求背景

用户当前执行 `git push -u origin feat/studio-generation-workbench` 失败，已通过前置分析确认失败并非由于“远端没有该分支”，而是 GitHub SSH 推送链路在真实写入阶段中断。用户要求由代理直接完成配置，并确保该分支成功推送到远端。

## 目标

- 配置本机 GitHub SSH 连接改走稳定的 443 通道
- 保持当前仓库 `origin` 地址可继续使用
- 验证远端读写链路恢复正常
- 成功执行 `git push -u origin feat/studio-generation-workbench`
- 确保远端创建同名分支并建立 upstream

## 非目标

- 不修改业务代码逻辑
- 不重写 Git 历史
- 不切换仓库 remote 到其他 owner 或其他仓库
- 不引入与 GitHub 访问无关的 SSH 全局配置

## 输入输出

### 输入

- 当前仓库本地分支：`feat/studio-generation-workbench`
- 当前 remote：`git@github.com:quboliu/code-scalpel.git`
- 当前本机无 `~/.ssh/config`

### 输出

- 可用的 `~/.ssh/config`
- 必要的 `known_hosts` 信任记录
- 成功的远端推送结果
- 本任务完整交付文档

## 影响范围

- 当前用户本机的 GitHub SSH 访问配置
- 当前仓库的远端分支状态
- 当前仓库的 `docs/change/202603240424-github-ssh-443-push-fix/` 文档目录

## 约束条件

- 需尽量保持改动最小，避免影响其他 SSH 主机
- 若 `known_hosts` 缺少 `ssh.github.com:443` 指纹，需先建立信任
- 必须先验证再执行真实 push

## 风险点

- 写入 `~/.ssh/config` 可能影响其他 GitHub 仓库访问方式
- 若主机指纹信任配置不正确，会导致 SSH 连接失败
- 若真实 push 仍失败，需要继续区分是网络链路还是仓库侧策略问题

## 验收标准

- `ssh` 到 GitHub 443 通道认证成功
- `git ls-remote origin` 成功
- `git push --dry-run -u origin feat/studio-generation-workbench` 成功
- `git push -u origin feat/studio-generation-workbench` 成功
- `git ls-remote --heads origin feat/studio-generation-workbench` 可看到远端分支
