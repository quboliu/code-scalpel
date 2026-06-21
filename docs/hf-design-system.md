# HF 化设计系统规范（统一契约）

> 全项目页面 HF 化重构的**单一契约**：Claude 与所有 Codex 实施者都必须照此做，保证一致性。
> 配套：`docs/hf-design-benchmark.md`（为什么/参照谁）。本文是「怎么做」。

## 0. 核心原则
- **借皮不借骨**：借 HF 的视觉语言/密度/组件/排版/配色；布局对齐 Code Scalpel 自身功能；不照搬 HF 的 models/datasets/spaces 结构，不新增 HF 专属页。
- **亮底基调**：页面底色纯白/极浅灰；深色只上组件（按钮/答案卡/头像）。
- **去金**：主按钮黑 `bg-primary`(0 0% 9%)；金色不再是核心主题色（图谱 dark-luxury 主题除外）。
- **密度向 HF 收**：一屏更多真实内容，卡片/间距收紧。
- **大改不丢功能**：只改皮、不改业务逻辑；对等才 cutover；每页 live 截图验收 console error 0。

## 1. 现状诊断（survey 结论）
列表页（codesets/diagram-sets/market/skills/studio）**各自都还行，但互不一致**：页头各写各的、过滤器位置不一（codesets 左栏 / 其余顶部）、卡片样式各异。**最大 HF 差距 = 不一致**。→ 统一收敛是本次重构主线。详情/子页（codeset [id] 各 tab、workbench、tack、tasks）多为真正待提质的页。

## 2. 页面骨架（统一）
- **Shell**：`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8`。
- **PageHeader（所有页统一）**：左 = 标题(`text-2xl font-bold`) + 计数(`text-sm text-neutral-500`) + 描述(次行)；右 = 主操作（黑按钮）。
- **列表页布局（统一成 HF models 式）**：左 `FilterRail`（faceted：语言/类型/状态/可见性，色点 + 计数）+ 右内容区（搜索条 → 排序 `SortMenu` + 视图 `ViewToggle` → `AssetGrid`/密集列表）。
  - **收敛动作**：diagram-sets/market/skills/studio 现在的顶部过滤 → 改成与 codesets 一致的左 `FilterRail`。
- **详情页（codeset [id] 等）**：顶部 = 实体头（名称/语言/可见性/操作）；下方 = HF 式 tab 导航（Graph / Files / Analysis / QA …）；内容区密排。对标 HF model 详情页。

## 3. AssetCard（一个组件吃所有资产类型）
锚点：`类型图标(色块) + 类型标签 + 更新时间(右上)` → `标题(truncate)` → `1-2 行描述(line-clamp-2)` → `tag 行(语言色点 / 引擎 / 分类多彩小药丸) + 可见性/来源`。
- 紧凑：`rounded-xl border border-black/[0.07] p-4 hover:border-black/15 hover:shadow-sm`。
- 语言色用 `lib/lang-color.ts`（GitHub linguist）；分类/引擎用既有 `tag-color.ts`。

## 4. 排版 / 密度 token
- 标题 `text-sm`~`text-base`、元数据 `text-xs`(11-12px)、卡片间距 `gap-3`、padding `p-4`。比现状收一档。
- 字体 Inter（已切）+ 代码标识符等宽 Maple Mono。

## 5. 配色
- 中性灰阶（neutral）+ 黑主按钮 + 细边框 `border-black/[0.06~0.1]`。
- 语言色点、分类多彩小 tag（克制，单 tag 不超 2-3 色域）。

## 6. 共享组件（落 `web/app/src/components/hf/`，收敛现有重复）
`PageHeader` · `FilterRail` · `AssetCard` · `AssetGrid` · `Tag` · `DataTable` · `EmptyState` · `CardSkeleton` · `SortMenu` · `ViewToggle`。
> 实施者优先**复用/收敛现有组件**（如 market 的 AssetCard 家族），不平行造新轮子。

## 7. Do / Don't
- ✅ 复用现有数据/接口，只改展现层；保留所有功能与交互。
- ✅ 每页改完自查：功能在不在、密度够不够、与金标准页一致不一致。
- ❌ 不照搬 HF 内容；❌ 不删功能换"优雅降级"；❌ 不在 worktree 跑 live compose。

## 8. 逐页 HF 对标映射（简表）
| 我们的页 | 对标 HF 模式 |
| --- | --- |
| /codesets, /diagram-sets, /skills, /doc-collections | models/datasets 列表：左 faceted rail + 卡网格 |
| /market, /studio | hub 浏览：类型 tab + faceted + 卡网格 |
| /codesets/[id] + tabs | model 详情：实体头 + tab 导航 + 密排内容 |
| /tack/*, /tasks/*, /workbench/* | 设置/工作台：统一 PageHeader + 密排，深色只上组件 |
| /login, /register | 简洁居中卡，黑主按钮 |

## 9. 编排
- 基础（规范 + 金标准 codesets 页 + 共享组件）由 Claude 做；其余页按 Phase 分批派 Codex（worktree、`codex exec < /dev/null`、prompt 内附本规范 + 金标准页路径 + 目标页 + 不丢功能硬约束）。
- Claude 逐个 review → 集成 → build 部署 → puppeteer 截图（中/英、登录态、console 0）→ 勾掉路线图。

## 10. 参考源码（本地，已 gitignore；所有实施者必读）

参考项目源码已 clone 到本地 `_reference/`（gitignored，绝对路径可读，worktree 内也用绝对路径）：
根：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/_reference/`

| 仓库 | 栈 | 用途 |
| --- | --- | --- |
| `hugging-face-clone/` | **Next.js + TS + Tailwind（我们的栈，首选直接抄）** | DOM/Tailwind 类直接移植 |
| `csghub/` | Vue | 最完整的 HF 化色板/设计 token |
| `chat-ui/` | SvelteKit（HF 官方） | HF 真实设计语言/灰阶/utilities |
| `KohakuHub/` | Vue + UnoCSS | repo 详情/文件页布局 |

**逐模式 → 参考文件（首选 hugging-face-clone）**：
- 顶栏：`hugging-face-clone/ui/blocks/NavHeader/index.client.tsx`（+ `SearchBar.client.tsx`）
- 布局壳/页头：`hugging-face-clone/app/layout.tsx`、`app/datasets/ContentLayout/`、`.../DatasetsHeader.tsx`
- 卡片：`hugging-face-clone/app/datasets/ContentLayout/DatasetCard.tsx`（icon+title+元数据·分隔点·下载/收藏/日期）
- 列表+faceted 侧栏：`hugging-face-clone/app/datasets/TabsLayout/index.client.tsx` + `ContentLayout/DatasetsList.tsx`；Vue 版 `csghub/frontend/src/components/shared/RepoCards.vue` + `TagSidebar.vue`
- 详情+tab：`csghub/frontend/src/components/shared/RepoTabs.vue`、`KohakuHub/.../repo/RepoViewer.vue`；tab 样式参考 `hugging-face-clone/app/datasets/TabsLayout/index.client.tsx`（active=bg-black text-white）
- 设计 token/色板：`hugging-face-clone/tailwind.config.js`（Inter + IBM Plex Mono + blue primary）；**完整 HF 灰阶/brand/语义色板看 `csghub/frontend/tailwind.config.js`**；HF 官方灰阶 `chat-ui/src/styles/main.css`
- UI 原语（CVA Button 等）：`hugging-face-clone/ui/components/Button/Button.tsx`

> 派 Codex/subagent 时，prompt 内必须写明：先读上面对应参考文件 + 本规范，再动手；借皮不借骨、不丢功能。
