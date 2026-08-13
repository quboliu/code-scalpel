# 交付说明

task-id：`202608130423-build-boundary-migration`

## 交付结论

Code Scalpel 已从“源码与运行数据混放”切换为“Aranya 保存源码/配置/文档，BUILD 保存依赖、构建、
测试、部署和持久化状态”。现有正式数据未重置，Code Scalpel 服务按用户要求保持停止。

后续部署必须通过仓库路径脚本和 Compose 审计：固定根为
`/home/muxunting/WorkSpace/BUILD/projs/code-scalpel/`，不能用环境变量把可变状态重定向回 Aranya 或
其他项目目录。备份 Aranya 时不得使用 `-L` 或 `--copy-links`。

## 安全边界

- 没有删除或重建数据库、对象存储、监控、缓存、memory 与 seed assets 的内容。
- 没有删除 Docker named volume，也没有运行全局 prune。
- 没有停止、删除或清理 CodeJym 等其他项目资源。
- 没有 commit、push、发布或重启 Code Scalpel。
- 用户原有的未跟踪 agentic task 目录保持不变。

## 回滚提示

若确需回滚，先确保 Code Scalpel 仍完全停止，再按 `03-design.md` 的精确映射原子移回目录。
不得把 Aranya→BUILD 兼容链接作为长期回滚；不要用递归清理命令处理 Aranya、BUILD 根或 Docker 全局资源。
