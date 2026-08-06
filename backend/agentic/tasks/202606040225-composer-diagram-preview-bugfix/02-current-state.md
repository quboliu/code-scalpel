# 02 现状分析

## 文档信息

- Task ID: 202606040225-composer-diagram-preview-bugfix
- 需求标题: 修复 Composer `@` 浏览图集时预览破图
- 日期: 2026-06-04
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 |
| --- | --- |
| `web/app/src/components/composer/BrowseModal.tsx` | `@` Browse all 的左列表 + 右预览 |
| `web/app/src/components/cody/codyRegistry.tsx` | Cody diagram set 候选 meta，包含 `thumbnail`、`source` |
| `web/app/src/components/doc-workbench/docRegistry.tsx` | Doc 表面的 diagram set 候选 meta |
| `web/app/src/lib/api.ts` | `DiagramSetDetail` 类型与 `/diagrams` API wrapper |
| `web/app/src/components/market/MarketQuickLook.tsx` | 已有 thumbnail URL 解析示例 |

## 2. 当前调用链

```text
用户 @ → Browse all → 选择 Diagram set tab
  -> BrowseModal activeConfig 只拉 diagram_set
  -> useCandidates 调 Cody registry fetcher
  -> api.composer.candidatesDiagramSet(...)
  -> GET /api/v1/diagrams
  -> CandidateItem.meta.thumbnail/source
  -> BrowseModal.Preview 直接用 <img src={String(meta.thumbnail)}>
```

## 3. 截图证据

用户截图 `PixPin_2026-06-04_14-24-09.png` 显示：

- 右侧预览标题为“未命名图”，kind 为 Diagram set，engine 为 mermaid。
- 图片区域显示浏览器破图图标和 alt 文本“未命名图”。
- 下方源码块正常显示 `flowchart TD ...`。

## 4. 初步代码观察

- `BrowseModal.Preview` 中 `const thumb = meta.thumbnail`，只要 truthy 就渲染 `<img>`。
- `BrowseModal.Preview` 没有解析相对 URL、MinIO object key 或 API proxy path。
- `MarketQuickLook` 已有 `resolveThumbnailUrl(thumbnail)`，如果 thumbnail 是非 http 字符串，会拼接 `resolveApiBase()`。
- 当前仍需真实页面和网络证据确认 `img src` 实际值、请求状态、以及 thumbnail 字段形状。

## 5. 现状结论

真实复现后的证据：

- 修复前 BrowseModal overlay 内存在 `img[alt="未命名图"]`。
- `src = /diagrams/6d442a23-0767-4fe6-a19a-5385914700c8/thumbnail?v=1780457057`。
- 浏览器实际请求 `http://192.168.67.3:3000/diagrams/6d442a23-0767-4fe6-a19a-5385914700c8/thumbnail?v=1780457057`，返回 404。
- 直接请求 API base `http://192.168.67.3:8080/api/v1/diagrams/6d442a23-0767-4fe6-a19a-5385914700c8/thumbnail?v=1780457057` 也返回 404。
- DOM 中图片 `complete=true`、`naturalWidth=0`、`naturalHeight=0`，console 有图片 404 错误。

因此当前问题不是单纯 URL 拼错。数据层把该图集 `thumbnail_status` 标为 `ready` 并返回 thumbnail path，但后端 thumbnail proxy 404；前端 BrowseModal 又无条件优先渲染 `<img>`，导致用户看到破图。由于 diagram set 候选已内联 `source`，前端可以用 `GraphRenderer` 直接渲染图源码并保留源码块，避免请求缺失 thumbnail。
