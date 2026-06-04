# 交付总结 — 图卡片缩略图破图 + 详情预览截断修复

task: 202606040955-diagram-thumbnail-preview-fix
级别: A（多文件前端 bug 修复）

## 需求
两个 live bug（用户截图）：
1. **Bug 1**：新保存的图(fuckyou / ai_generated / user 自建)卡片**无缩略图**，显示破图图标。
2. **Bug 2**：点开图卡片详情弹窗，右侧预览框图**被截断**，要求像封面缩略图那样**完整自适应**。

## 现状/根因（证据驱动，非推演）

### Bug 1 根因
- DB 证据：所有图(含 2 张 ai_generated + 2 张 user)`thumbnail_status=ready`、thumbnail 路径已写(`diagram-thumbnails/<id>.svg`)，与 builtin 同格式。
- 症状级证据：`curl GET /diagrams/<ai_id>/thumbnail` → **404 0 字节**；builtin → 200 20KB 合法 SVG。
- 代码根因：`ThumbnailRef`(pkg/api/diagramset/service.go:299-320)在 `userID==uuid.Nil` 时**强制 `source_kind=builtin`**；而该缩略图路由注册在 auth group **之外**(handler.go:51，硬编码 uuid.Nil)——因为 `<img>` 标签带不了 Bearer。
- 结论：**所有 user/ai_generated 图缩略图被 serving 层永久 404**(注释自承 "builtin-only until thumbnails are versioned")，前端 `DiagramCard` 的 `<img>` **无 onError fallback** → 破图图标。预渲染 SVG 其实已在存储里，只是 owner 无法 serve。

### Bug 2 根因
- `DiagramDetailDrawer.tsx:198` 给共享 `GraphRenderer` 用固定 `className="h-44"`(176px) + 外层 `overflow-hidden`；GraphRenderer 内部 SVG 仅 `[&>svg]:max-w-full [&>svg]:h-auto`(index.tsx:121)——**只约束宽不约束高** → 高图溢出 176px 被裁。封面 `<img object-contain>` 能 fit，弹窗没 fit-to-container。

## 设计（纯前端，最小风险，no-downgrade）
不动后端 auth(改 `<img>` 鉴权是另一坨；预渲染 SVG 仅是性能优化，owner 客户端渲染本就是既有兜底路径，且懒加载只渲可见卡)：

- **Bug 1**：`DiagramCard` 加 `thumbFailed` 状态 + `<img onError>`；失败时落到既有客户端渲染(GraphRenderer)/占位分支——与"无 thumbnail"路径完全一致。builtin 仍走快 `<img>` 不变。owner/ai 图从"破图"→"客户端渲染出真图"(严格升级，无回归)。
- **Bug 2**：弹窗预览容器改为封面式 `aspect-video`，GraphRenderer 填满 + 传 `[&_svg]:max-h-full` 让 SVG 同时受宽高约束 → contain 完整显示，对齐封面。仅作用于该实例，不改共享组件其它调用。

## 后续可选（非本次，未做）
- 让 owner 预渲染缩略图真正可 serve(避免 My Diagrams 客户端渲染开销)：缩略图路由加 optional-auth + 前端 authed-blob，或签名 URL。本次用客户端渲染兜底已解决可见问题，留作性能 follow-up。
