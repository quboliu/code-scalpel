# 05 交付总结

## 1. 任务目标

在正式代码重构前，先判断当前代码结构中哪些 Module 应保留并深化、哪些历史路径可冻结后删除、哪些只是命名/位置需要迁移，避免后续重构失控。

## 2. 交付内容

- 新增长期方案文档：`docs/architecture/refactor-scope-2026-06-24.md`。
- 新增本任务 01-05 文档和 commands 记录。
- 明确四类范围：
  - 保留并深化：`pkg/assets`、统一 Agent Harness、Composer Context Resolution、artifact/lexicon、IR contract、graph map/cards 主干。
  - 冻结后删除：graph `_legacy` / `_v2` 逃生口、`graph-templates`、`analysis-templates`、`graph-db`、draw-v2 脚本、CLI 隐式 legacy flags 等。
  - 搬迁/改名：Studio → Bucket、pprof profile 命名、DrawChat surface adapter、Doc Workbench 命名等。
  - 加深 seam：Graph read-model、Agent runtime、API composition root、Doc Workbench。

## 3. 关键判断

- 当前项目不需要推倒重来，主干方向已经由 CONTEXT 和 ADR 确定。
- 最大问题不是目录不好看，而是旧路径未退役、底层 adapter 泄露、composition root 过胖、命名未跟上领域词表。
- 下一步最稳妥的切片是 R1：删除前端 redirect 兼容壳；若想先打后端地基，则开 R4：拆 `pkg/api/router.go` composition root。

## 4. 验证摘要

- 工作区只有新文档，未修改产品代码。
- `docs/architecture/refactor-scope-2026-06-24.md` 已人工阅读检查。
- 关键词检查覆盖 `_legacy`、`_v2`、Bucket、Studio、Graph read-model、Agent runtime、composition root 等关键判断。
- 未运行构建/测试，因为本轮无产品代码改动。

## 5. 闭环结论

本任务已闭环。后续代码重构可以直接基于 R1-R8 切片开工，优先建议从 R1 前端 redirect 兼容壳删除开始，建立小步验证节奏。
