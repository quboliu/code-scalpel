# 交付总结

本轮修复了新增 seed 验证仓库全部显示为 `polyglot` 的根因：`polyglot` 是 worker/执行模式标签，不是项目源码主语言；之前临时批量导入把它写进了 `projects.language`，API 又直接透传。

已完成：

- API 层新增项目语言规范化：只输出支持的源码语言；`polyglot`、`generation`、`system` 等运行时标签不会再作为项目语言展示。
- 当 `projects.language` 非源码语言时，优先用 fingerprint 语言分布推断主语言。
- 增量 worker 路径统一使用 `analyzerForJob()`，避免 legacy 与 incremental analyzer routing 漂移。
- fingerprint 在全局 IR 语言为运行时标签时按文件路径推断语言，降低后续语言分布再次污染风险。
- 修复本地 33 个 `seed-batch-*` 污染项目的 `projects.language`。
- 新增 Docker 基础镜像预热脚本和文档，解释并规避构建时反复拉重型 base image。

闭环结论：`seed-batch-*` 项目 API 已不再返回 `polyglot`，页面应恢复对应语言图标。Joern 系 worker 镜像因基础镜像下载过慢本轮未替换；这不影响已验证的 API 展示修复，但后续需要在基础镜像预热完成后再重建 Joern worker。
