# 交付总结：拆出 analysis snapshot readmodel seam

本任务将 `/graph/analysis/snapshots` 与 `/graph/analysis/snapshots/diff` 从旧 `AnalysisReader` 迁移到专用 `SnapshotReader`，并删除 `AnalysisReader`、`AnalysisAdapter`、`AnalysisFake` 及其旧测试。生产 `readmodel.Model`、Graph service 注入接口、HTTP handler 和测试 helper 均已同步改为 snapshot 语义。新增 `SnapshotFake` 覆盖列表和 diff 调用记录，并补充 API 注入测试确认两条 snapshot 路由走专用 reader。验证已通过相关包测试、更宽 API/agent 回归、`go build ./cmd/server` 和 `git diff --check`。本切片已闭环，未处理 Dependabot 漏洞，原因是用户已确认延后到后续重构阶段统一取舍。
