# 03 方案设计

## 结构化 patch 格式

在现有 `patch_json` 里新增字段：

```json
{
  "operation_type": "append_section",
  "markdown_patch": {
    "format": "markdown_ast_v1",
    "operations": [
      {
        "op": "append_section",
        "heading": "验证方案",
        "markdown": "## 验证方案\n\n..."
      }
    ]
  }
}
```

## 应用规则

- `replace_document`
  - 直接把 `markdown` 作为下一版正文。
- `append_section`
  - 在当前正文末尾追加 `markdown`。
- `replace_section`
  - 按 ATX heading 查找同名章节。
  - 找到后替换该 heading 到下一个同级或更高级 heading 前的内容。
  - 找不到时返回 `ErrProposalConflict`，并把 proposal 标记为 `conflicted`。

## 兼容规则

- 如果 `patch_json` 没有 `markdown_patch`，继续使用 `preview_markdown`。
- 如果 `markdown_patch.format` 不是 `markdown_ast_v1`，继续使用 `preview_markdown`。

## 变更点

- `pkg/api/doccreation/service.go`
  - 生成 proposal 时写入 `markdown_patch`。
  - apply 时通过 `applyProposalMarkdownPatch` 计算下一版正文。
  - section conflict 时更新 proposal status 为 `conflicted`。
- `pkg/api/doccreation/service_test.go`
  - 新增 append patch apply 测试。
  - 新增 replace section conflict 测试。
  - 新增 legacy preview fallback 测试。

## 验证方案

- `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go`
- `/usr/local/go/bin/go test ./pkg/api/doccreation`
