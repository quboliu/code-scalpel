# 03 方案设计

## 最终方案

新增 `GET /documents/:id/preview`，handler 解析文档 ID 与用户 ID 后调用 `Service.GetDocumentPreview`。service 复用 `GetDocument` 的可读权限和 public snapshot 规则，然后从文档 markdown 构建预览元数据。

## 接口契约

```json
{
  "summary": "文章摘要",
  "summary_source": "llm|heuristic|empty",
  "images": [
    {
      "index": 1,
      "url": "https://...",
      "alt": "原文 alt",
      "title": "原文 title",
      "caption": "图例",
      "description": "说明",
      "description_source": "caption|alt|nearby_text|filename|empty"
    }
  ]
}
```

## 摘要策略

- LLM 可用时，请求模型生成 2-3 句摘要。
- LLM 不可用、失败或返回空时，使用正文首段/正文纯文本截断兜底。

## 图片策略

- 支持标准 Markdown 图片 `![alt](url "title")`。
- 支持 Obsidian 图片嵌入 `![[path|caption]]`。
- caption/description 优先级：title、alt、后续图注段落、邻近正文、文件名。
- 在代码中保留 TODO：视觉模型配置后，用视觉信息补充缺失图像说明。

## 风险与回滚

- 风险：正则解析不能覆盖所有 markdown 变体；本轮先覆盖主流语法，并保持无图时稳定返回空数组。
- 回滚：移除 route 与 service 方法即可，旧接口不受影响。
