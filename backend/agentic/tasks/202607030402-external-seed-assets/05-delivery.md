# 交付总结

本次已将测试账号 codeset 源码素材从后端仓库工作区迁移到外部数据目录：

```text
/home/quboliu/WorkSpace/Aranya/Data/code-scalpel-seed-assets/codesets/
```

仓库内现在只保留 `seed-assets/codesets.manifest` 作为 Git 管理的项目清单，以及 `seed-assets/codesets/.gitignore/.gitkeep` 作为容器挂载目标占位。后端 seed 逻辑优先读取 manifest；manifest 存在时只导入清单列出的项目，manifest 缺失时保留旧的目录扫描兼容路径。

相关 compose 文件已改成显式嵌套 bind mount：仓库内 `seed-assets` 提供 manifest，外部 `Data` 目录提供真实 `codesets`。这样避免了软链在容器内不可解析的问题，也避免大体积测试素材继续污染仓库工作区。

已通过 `internal/bootstrap` 包测试、主栈/验证栈 compose config 校验，以及 manifest 与外部目录对账。live server 未在本任务中重启，避免立即触发 41 个 seed 项目的重打包/上传副作用。
