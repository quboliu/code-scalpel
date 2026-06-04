# 02 现状分析

## 文档信息

- Task ID: 202606040153-composer-mention-bugfix
- 需求标题: 修复 Composer 建议弹层与 `@` 资源可见性问题
- 日期: 2026-06-04
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: Cody overlay 的 panel/fullscreen Composer。
- 关键服务: 资源候选端点由 `/projects`、`/diagrams`、`/documents`、`/doc-creation/templates`、`/diagram-paradigms` 提供。
- 关键页面: Cody 全局浮层、`/diagram-sets`、`/doc-collections`。
- 配置位置: 无专门配置；登录凭证来自 compose 默认账号，验证时只走 shell env。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/components/composer/MentionPopover.tsx` | `/` 与 `@` 内联候选弹层渲染 | 可能 |
| `web/app/src/components/composer/Composer.tsx` | 触发检测、键盘导航、挂载 MentionPopover/BrowseModal | 可能 |
| `web/app/src/components/composer/useCandidates.ts` | 对所有 referenceKinds 并发拉候选并拍平 | 可能 |
| `web/app/src/components/cody/codyRegistry.tsx` | Cody 的稳定全集 registry 与候选 fetcher | 可能 |
| `web/app/src/lib/api.ts` | 前端资源候选 API 包装 | 可能 |
| `web/app/tailwind.config.js` | Tailwind theme token 注册 | 可能 |
| `pkg/agent/references.go` | Cody `/advisor/chat` 结构化引用水合 | 可能 |
| `pkg/api/diagramset/service.go` | `/diagrams` scope 过滤 | 可能 |
| `pkg/api/doccollection/service.go` | `/documents` owner-scoped 文档列表 | 待证据确认 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户在 Cody Composer 输入 @ 或 /
  -> Composer.refreshTrigger 打开 trigger
  -> useCandidates 并发调用 registry.referenceKinds[].fetch
  -> codyRegistry 调用 api.composer.candidates*
  -> 后端资源列表端点按登录用户过滤
  -> MentionPopover 渲染候选列表
  -> 用户选中后写入 ComposerReference tray
```

### 2.2 关键调用说明

- Cody registry 注释与 ADR 0015 一致，声明包含五类 `@` 资源：codeset、diagram_set、document、writing_paradigm、diagram_paradigm。
- `useCandidates` 对所有 referenceKinds 使用 `Promise.all` 并发拉取，再 `flat().slice(0, 24)`。
- `api.composer.candidatesDiagramSet` 修复前固定传 `scope=mine`。
- `api.composer.candidatesDocument` 固定传 `scope=mine`，但后端 `ListOwnedDocuments` 当前不处理 `page_size`，一次返回全部匹配文档。
- `MentionPopover` 当前是 `absolute bottom-full left-0 right-0`，挂在 Composer 的 `relative` 容器内。
- `pkg/agent/references.go` 修复前只接受 owner 图集；writing_paradigm 按 template id 查，但前端实际发送 template version id；没有 `file` kind 水合。

## 3. 当前实现机制

### 3.1 功能行为

- 输入 `/` 后渲染 command 模式，行内显示 skill 或 builtin。
- 输入 `@` 后渲染 reference 模式，行内显示拍平后的资源候选。
- 选中候选后不把 token 写入正文，而是在托盘中显示结构化引用 chip。

### 3.2 关键逻辑

- 触发符必须位于行首或前面是空白，避免路径和 email 误触发。
- 空 query 时也会拉候选，方便用户输入裸 `@` 即看到可用资源。
- 候选总数硬截断为 24，目前按 referenceKinds 顺序拍平。

### 3.3 已有保护/约束

- owner-scoped `scope=mine` 已由前端传入。
- diagram set 的 `scope=mine` 在后端表示“我的非 builtin 图集”，符合 `/diagram-sets` 作为我的资产管理页的语义。
- document 列表用 `documents.created_by = user` 且 `document_collections.owner_id = user` 双重判定。

## 4. 已知问题

- 真实浏览器复现显示 `/` 与 `@` 弹层根节点 computed `backgroundColor = rgba(0, 0, 0, 0)`、`zIndex = auto`，截图中后方内容视觉透出。
- Tailwind 证据显示 `globals.css` 定义了 `--popover`/`--popover-foreground`，但 `web/app/tailwind.config.js` 未注册 `popover` 色板，导致 `bg-popover`/`text-popover-foreground` 未生成有效 CSS。
- API 证据显示 `/diagrams?scope=mine&page_size=200` 只有 4 条，而 `/diagrams?page_size=200` 有 145 条；其中 `/diagrams?scope=public&source_kind=builtin&page_size=8` 返回 total 141。用户在 `/diagram-sets` 看到的“大量资源”主要是平台 builtin 图集，不在修复前 Cody `@diagram_set` 候选里。
- API 证据显示 `/documents?scope=mine&page_size=200` 返回 total 12；`/space/my-files?kinds=markdown&page_size=50` 返回 total 15。`/doc-collections` 页面会汇聚 Space markdown file，但修复前 Cody 没有 `file` kind。
- `useCandidates` 修复前 `perKind.flat().slice(0, 24)` 按 registry 顺序截断。复现中 `writing_paradigm` API 返回 2 条，但裸 `@` DOM 只出现 1 条，说明后置类型会被前置类型挤占。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Composer 共享组件。
- Cody registry。
- 资源资产列表服务。

### 5.2 相关接口

- `/api/v1/projects`
- `/api/v1/diagrams`
- `/api/v1/documents`
- `/api/v1/doc-creation/templates`
- `/api/v1/diagram-paradigms`

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- `projects`
- `diagram_sets`
- `documents`
- `document_collections`
- `document_templates`
- `document_template_versions`
- `diagram_templates`
- `project_space_items`
- `project_space_revisions`
- `project_space_blobs`

## 6. 上下游影响

### 6.1 上游依赖

- 登录态和当前用户 ID。
- 资源资产模块的 owner/visibility 语义。

### 6.2 下游影响

- Cody 发送给 advisor 的 `references[]` 结构化负载。
- agent reference resolver 对 `diagram_set`、`document` 等 kind 的水合。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，真实截图与 DOM/CSS 计算值已证明弹层透明；API 证据已证明 `@diagram_set` scope 与资产页默认可见范围不一致，`file` kind 缺失，候选拍平截断会饥饿后置类型。
- 主要缺口: Tailwind popover token 缺失、MentionPopover 层级不足、Cody registry 未包含 builtin 图集与 Space markdown file、agent resolver 与前端引用 kind/id 合同不一致。
- 后续设计重点: 共享弹层最小修复；Cody registry 明确自有 + builtin/system 可见边界；候选按 kind 轮询合并；`pkg/agent` resolver 与前端合同对齐并补回归测试。
