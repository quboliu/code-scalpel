# 交付总结：运行时容器、二进制与进程总账

task-id：`202608082332-runtime-container-process-ledger`

已在《01｜业务全景与总体架构》第 5.2 节新增运行时深挖内容：明确 28／27／24／6／11／32 等不同计数口径；逐项列出 24 个常驻容器、入口与临时子进程；解释 Docker/Compose、`depends_on`、healthcheck、`exec`、`spawn` 和跨容器调用之间的边界；给出核心应用服务生产 Job、独立 Worker 消费 Job 的真实启动与服务关系；补充 Prometheus 当前只覆盖选定 Worker 的事实。

后续完成全文命名迁移：具体项目角色统一称为“核心应用服务（`codescalpel-server`）”，并与 Compose `server`、container `codescalpel-server`、process `/app/server`、HTTP API 能力和 Gin + `net/http` 实现明确分层。六张相关图片已由 Image Gen 在保持架构关系不变的前提下生成术语校正版，四组底层结构图恢复为英文版在上、中文版在下。原始两张总账图和六张编辑图的最终 Prompt set 已记录在 `image-prompts.md`。

文章门禁与 55 个既有 Mermaid block 解析全部通过；六张新图格式、尺寸、引用和旧链接清理均通过。未修改产品源码，未提交或推送。
