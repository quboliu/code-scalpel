# 交付记录

> task-id: `202608081240-redraw-container-architecture`

## 交付内容

- 正文只保留一张 Image Gen 精绘架构图；
- 原 Mermaid 已彻底删除，不折叠、不移入附录；
- 最终图片使用版本化的 `source-verified` 文件名；
- 逐箭头源码账本、基础 prompt、每次定向纠错 prompt 和淘汰原因均保存在本任务目录；
- 在“5.2 为什么 API 与分析 Worker 要分进程”下先定义两个角色，再解释进程隔离；
- 产品源码没有变化。

## 关键事实纠偏

重画不是单纯美化。源码复核推翻了旧图的两个含混点：

1. Java、Rust、C、C++、Python、TypeScript 等 `worker-*-runtime` 并非中央 Analysis Worker 的远程 runtime，而是各自运行完整 Worker 主程序、连接 PG/Neo4j/MinIO 的独立容器；
2. Renderers 由 Gin API 进程中的 proxy/validator/thumbnail runner 调用，不应简单画成 Generation Worker 的专属下游。

最终图已经按这两个事实重新组织。

## Image Gen 使用说明

- 使用内置 Image Gen，没有使用 CLI fallback；
- use case：`infographic-diagram`；
- 最终基础 prompt：`imagegen-prompt-v3-simplified.md`；
- 最终采用的窄化策略：以观测路径正确的版本为基准，删除不可靠紫线，将 Worker—Data 事实放入卡片，再删除有遮挡歧义的 Analysis metrics 线；
- 最终图没有让生成模型决定技术事实，所有内容均回到 `04-edge-ledger.md` 仲裁。

## 清理

第一次复制进研究目录的候选图 `01-current-container-architecture.png` 未被文章引用，已删除；原始生成文件仍保存在 Codex generated_images 目录，可恢复。研究目录只保留最终 `source-verified` 版本。
