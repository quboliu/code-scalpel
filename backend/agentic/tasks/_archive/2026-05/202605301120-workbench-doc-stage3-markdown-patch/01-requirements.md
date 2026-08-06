# 01 需求分析

## 背景

PRD 明确要求 Agent 修改不能直接覆盖正文，必须走 proposal pipeline。proposal 需要同时保存结构化 patch 和应用后的完整预览。MVP 操作集包括 `replace_document`、`append_section`、`replace_section`，冲突第一版不做自动 merge，标记 `conflicted`。

Stage 2 已让 proposal 能关联真实 Doc Agent session，但当前 apply 仍主要依赖 `preview_markdown` 整体替换，`patch_json` 只是元数据，不足以支撑后续 AST patch、冲突检测和审查。

## 目标

- `patch_json` 新增结构化 `markdown_patch`。
- apply proposal 时优先按 `markdown_patch` 应用，而不是直接信任 `preview_markdown`。
- 支持 `replace_document`、`append_section`、`replace_section` 三种操作。
- `replace_section` 找不到目标 heading 时标记 proposal 为 `conflicted`，不生成 revision。
- 旧 proposal 没有 `markdown_patch` 时继续 fallback 到 `preview_markdown`，保持兼容。

## 非目标

- 不引入完整 Markdown AST 第三方库；本阶段先做 ATX heading 级结构化 patch。
- 不做复杂 merge；PRD 明确第一版冲突只标记 `conflicted`。
- 不改 HTTP response shape。

## 验收标准

- 单元测试覆盖结构化 append patch apply。
- 单元测试覆盖 replace section 缺失时 proposal 标记 conflicted。
- 单元测试覆盖无 `markdown_patch` 旧 proposal 仍可按 preview fallback。
- `go test ./pkg/api/doccreation` 通过。
