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

## 实际实施（含 live 验证暴露的两处修正）

并行派两个 worktree subagent(各改一文件)+ 主控 review/合并/部署/live 验证：

- **Bug 1**(`DiagramCard.tsx`)：subagent 先做 `onError`→客户端渲染兜底。live 验证发现虽破图=0，但 `<img>` 仍请求注定 404 的代理 URL → **4 个 console 404**(frontend-verify 门禁失败)。主控**收紧为按 `source_kind` gate**：仅 builtin 走 `<img>` 快路，owner/ai_generated 直接客户端渲染——零 404 噪声(`onError` 留作 builtin 对象缺失兜底)。
- **Bug 2**(`DiagramDetailDrawer.tsx`)：subagent 先做 `aspect-video` + `[&_svg]:max-h-full`。live 验证(开高图 PostgreSQL plantuml)发现**高图仍溢出**(svgH=1028 >> 容器 197，fitsH=false)——根因:`max-h-full` 百分比相对 svg 父级(GraphRenderer 内 auto-height flex div)=内容高=无约束。主控加 **`[&>div]:h-full`** 让父取容器定高(197)，`max-h-full` 才生效 → 高图真 contain。

## live 症状级验证（frontend-verify，真实 192.168.67.3:3000）

- **Bug 1**：列表 broken `<img>`=0；fuckyou/未命名图/PostgreSQL/MySQL 等 owner/ai 图全部渲染出真图(截图确认)；**CONSOLE_ERRORS=0**。
- **Bug 2**：详情抽屉开高图 PostgreSQL(plantuml)——预览 svg **1028→163px**，容器 351×197，`fitsW=true fitsH=true`、svg 完全在容器内不截断，整张架构图完整可见(截图确认)；**CONSOLE_ERRORS=0**。
- 前端镜像重建部署(next build 自带 tsc 把关,EXIT 0)。builtin 图仍走快 `<img>` 无回归。

## 闭环结论
✅ 两 bug 均 live 验证修复，零 console error，无回归。纯前端、加法式、可秒回滚。

## 后续可选（非本次，未做）
- 让 owner 预渲染缩略图真正可 serve(避免 My Diagrams 客户端渲染开销)：缩略图路由加 optional-auth + 前端 authed-blob，或签名 URL。本次用客户端渲染兜底已解决可见问题，留作性能 follow-up。

---

## 追加(同任务,Bug1 修复暴露的两个连带问题)

用户复测发现:(问题1)新建图封面预览被**截断**;(问题2)mermaid 图详情抽屉预览**空白**(封面却有)。puppeteer 确认根因:

- **问题1**:Bug1 让 owner 图封面改走客户端渲染,而封面 GraphRenderer 用 `[&>svg]:h-auto`(只约束宽)→ 高图顶部裁断(fuckyou/PostgreSQL/未命名图/MySQL 封面 svg 高 161~1028 全 clipped)。
- **问题2**:封面 + 抽屉渲同一张 mermaid → `renderMermaid` 用**每实例 renderId(都从 1 起)**作 DOM id → 都得 `mermaid-1` → svg id 冲突,内嵌 `<style>#mermaid-1` 与 `url(#mermaid-1-…)` marker 碰撞 → 抽屉 svg 有尺寸但内容空白(measure 显示 300×150 默认空盒)。

**标准重构修复**(替掉之前各调用点反复翻车的 tailwind 补丁):
- GraphRenderer 新增 `fit` prop:容器定高 + 强制 svg `width/height:100%` 靠 viewBox `preserveAspectRatio=meet` 真 contain(引擎无关)。DiagramCard 封面 + DiagramDetailDrawer 预览都传 `fit`,删各自临时选择器。
- mermaid DOM id 改模块级全局自增(`mermaid-N`),跨实例唯一。

**live 验证**:封面全部 `clipped=false`(svg 301×161 in 317×178);高图 plantuml + mermaid 抽屉均完整 contain;mermaid 抽屉 svg 含 16 节点 14 边、id 唯一(mermaid-3)、完整可见(截图确认);CONSOLE_ERRORS=0。commit `1d494f8b`。

**教训**:前两版在调用点用 tailwind 选择器逐个 patch,对不同引擎 svg 反复翻车——这是七拼八凑。最终在共享组件加 `fit` 模式才是标准解。每次都靠 live 症状级验证(截图 + measure node/edge 数)抓出"svg 有尺寸但内容空白"这类 build 测不出的问题。
