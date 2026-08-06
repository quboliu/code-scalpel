# 交付总结

## 已完成

1. 修复普通 worker stale recovery 误恢复 artifact/hook job 的所有权问题。
2. artifact processor 增加有界并发、heartbeat、per-track timeout、专用 stale recovery/reconciler。
3. `profile` track 改为等待同 project/version 的 enrich 与 lexicon 成功后再 claim。
4. enrich/lexicon 最终失败时，相关 profile 会带依赖错误一起失败，避免永久 pending。
5. artifact recovery 会收敛历史上已失败依赖留下的 pending profile。
6. 增加队列 ownership、artifact dependency gating、timeout/retry 一致性、run/job reconciler、worker pool 避免队头阻塞等回归测试。
7. 部署核心 worker 与 generation worker，目标项目脏状态已恢复为一致 pending。
8. 增强 Joern worker 构建缓存：支持本地预置 zip + 固定 BuildKit cache id + 预下载脚本。
9. 为 generation-worker 显式配置 `ARTIFACT_WORKER_CONCURRENCY=8`，避免 38 个 seed 仓库的 artifact backlog 长时间阻塞用户当前查看项目。

## 暂未完成

Joern worker 镜像未完成重建。原因是本机从 GitHub 下载 `joern-cli-v4.0.548.zip` 速度约 0.7MB/s，剩余约 40 分钟；已中断并改造缓存链路。后续可先执行 `scripts/prefetch-joern-cli.sh`，再重建 Joern runtime worker。

目标项目已被运维重排到 artifact 队首，并完成 enrich、lexicon、profile、diagram 四个 track。`profile` 已生成成功。

## 注意项

polyglot worker 的上游 compose 文件与主后端共用 `code-scalpel-worker:latest` 镜像标签，这是一个独立隐患。本轮用临时 override 恢复运行；建议后续在 polyglot worktree 中把服务镜像名改成独立的 `code-scalpel-worker-polyglot:latest`。
