# 05 交付总结

## 文档信息

- Task ID: 202605280225-v14-5-joern-slim
- 需求标题: v1.4 #5 worker-joern 镜像瘦身 5.47GB → 目标 3GB-
- 日期: 2026-05-28
- 负责人: Codex（实现）+ Claude（复核 / 落盘 / 提交）

## 1. 变更说明

`deployments/docker/worker-joern/Dockerfile` 在 Joern 解压后追加一段裁剪：

- 删除 11+ 个生产不用的 frontend 启动脚本（abap2cpg / csharpsrc2cpg / ghidra2cpg / gosrc2cpg / javasrc2cpg / jimple2cpg / jssrc2cpg.sh / kotlin2cpg / kotlinsrc2cpg / php2cpg / phpsrc2cpg / rubysrc2cpg / swiftsrc2cpg.sh）及全部 `.bat`。
- 删除对应 `frontends/<name>` 目录与 `lib/io.joern.<name>*` jar。
- 保留 rust2cpg / c2cpg / pysrc2cpg + semanticcpg，并用 `test -x` / `test -d` / `test semanticcpg jar` 断言在 build 阶段守护保留项，误删即 build 失败。

不改 Go worker、cpg-to-ir.sc、docker-compose、proto。

## 2. 验收结果

| 验收项 | 目标 | 实际 | 结果 |
| --- | --- | --- | --- |
| 镜像体积 | < 3GB | 2.46GB（joern-cli 463MB） | 通过 |
| 保留 frontend | rust/c/py 完好 | frontends/ 仅剩 c2cpg/pysrc2cpg/rust2cpg | 通过 |
| 端到端分析 | 真实源码出图 | cpp-mini → c2cpg → cpg-to-ir.sc 出 7 类边 | 通过 |

详见 04-verification.md。

## 3. 关键发现

- 当前 `code-scalpel-worker-joern:latest`（2.46GB）即由本 Dockerfile 内容构建（codex 在 worktree build，与本次落 main 的 Dockerfile 字节一致），运行中的 4 个 joern worker 已在用 slim 镜像。
- 瘦身只动无关 frontend；rust2cpg/c2cpg/pysrc2cpg 二进制与共享核心 jar 未触碰，故行为与瘦身前等价。

## 4. 事故记录与纪律

本任务 codex 在 worktree 跑 `docker compose up --force-recreate` 触发主库数据「丢失」（固定 container_name + 相对 .data bind mount 把卷重指到 worktree 空目录）。已从主仓库 `docker compose up -d --force-recreate postgres neo4j minio server` 恢复，7 项目 + Neo4j 节点全部找回。纪律已沉淀：**worktree codex 只允许 `docker build`，绝不碰运行容器 / compose up**；docker 验证由 Claude 在主仓库做。

## 5. 闭环结论

本任务已闭环。Dockerfile 裁剪落 main，slim 镜像经真实 C++ 源码端到端验证可用，体积达标。
