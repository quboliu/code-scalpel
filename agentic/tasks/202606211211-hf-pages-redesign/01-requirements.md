# 01 需求 —— 全项目页面 HF 化重设计（逐页改造）

## 目标
把项目所有页面（共 **61 个 route**）逐个改造成 Hugging Face 风格审美，**借皮不借骨**：
借 HF 的视觉语言 / 密度 / 组件 / 排版 / 配色，布局对齐 Code Scalpel 自身功能，不照搬 HF 结构。
参照：`docs/hf-design-benchmark.md`（HF 本尊 + chat-ui / esmadrider clone / csghub / KohakuHub）。

## 用户硬要求
不怕痛、不怕重构、不偷懒、不走捷径。商业级，不做玩具 demo。每页 live 截图症状级验收。

## 方法（不走捷径的关键）
**先抽共享 HF 设计系统，再逐页套用**——多页共享组件，改组件 = 一次抬升多页，比逐页手抄一致风格更对：
- `PageHeader`（标题+描述+主操作，HF 风）
- `FilterSidebar`（faceted 过滤，对标 HF models 页左栏）
- `ListCard` / `DenseRow`（紧凑卡/行，类型图标+元数据+tag）
- `DataTable`（密集表）
- `Tag`（语言色/分类多彩小药丸）+ 密度 token
共享件落 `web/app/src/components/hf/`（或复用现有 + 收敛）。

## 路线图（按价值/曝光排序，逐页打勾）

### Phase 1 · 列表/枢纽页（建立设计系统，最高价值；对标 HF models/datasets/hub）
- [ ] `/codesets`（代码集列表）← HF models 列表 ★起点
- [ ] `/diagram-sets`（图表列表）← HF datasets
- [ ] `/market`（广场/浏览）← HF hub faceted browse
- [ ] `/skills`（技能列表）
- [ ] `/doc-collections`（文档列表）
- [ ] `/studio`（创作之家聚合）

### Phase 2 · 认证页（小、高曝光、快赢）
- [ ] `/login`  [ ] `/register`

### Phase 3 · 代码集详情 + 标签页（model-detail 对标，最复杂）
- [ ] `/codesets/[id]`（详情主页）+ 子页：`graph` `graph/map` `graph/catalog` `files` `analysis`
  `insights` `qa` `query` `explorer` `catalog` `lexicon` `profile` `runs/[runId]`
  `artifacts/[artifactId]` `agent` `agent/decks` `agent/run/[slug]` `space` `upload` `new`
- [ ] `/diagram-sets/[id]`  [ ] `/doc-collections/[documentId]`

### Phase 4 · 工作区/配置/任务
- [ ] `/workbench` + `code` `doc` `draw`
- [ ] `/tack` + `hooks` `llm` `memory` `skills` `tools` `workflows`
- [ ] `/tasks` + `all` `agent` `routines` `routines/[id]` `services`
- [ ] `/assistant`

### Phase 5 · 模板 & 清理/legacy（先查后改，可能是删/重定向而非重设计）
- [ ] `/graph-templates` `/graph-templates/[templateId]` `/analysis-templates`
- [ ] **`/graph-db/*`（疑似 /codesets/[id]/* 的 legacy 重复）—— 先查是否废弃，废弃则收敛/重定向，不盲目重设计**

## 共享纪律
- 亮底基调不变（深色只上组件）；去金已定；密度向 HF 收。
- 大改不丢功能；对等才 cutover；每页改完 build+部署+puppeteer 截图（中/英、登录态）验收 console error 0。
- 每页或每 Phase 一个独立 commit，footer `task: 202606211211-hf-pages-redesign`。

## 进度
- ✅ **Phase 0 首页** —— 真实 feed + hero 收紧（e90188ce）
- ✅ **HF 设计系统基础** —— components/hf/ 7 组件（5f499028）
- ✅ **Phase 1 列表页（6 页）** —— /codesets 金标准 + diagram-sets/market/skills/doc-collections/studio
  全部收敛到统一 PageHeader+FilterRail+AssetCard，live 验证 console 0、功能零丢、卡数对真实数据
- ✅ **Phase 2 认证**（login/register 去金 HF auth card）
- ✅ **Phase 4 配置/工作台**：tack/tasks/assistant hub + tack/*（6）+ tasks/*（5）子页
- ✅ **Phase 3 codeset 详情**：SHELL（HF model-detail 框架，框住 ~15 tab）+ info tabs（catalog/lexicon/insights/profile/analysis）+ 交互 tab chrome（qa/agent/space）
- ✅ **独立详情编辑器**：diagram-sets/[id]、doc-collections/[documentId]（HF chrome + 编辑核保留）
- ✅ **Phase 5 legacy 已查实为 redirect**（graph-templates / graph-db/* / analysis-templates → 保留重定向，非真页，免重设计）
- ✅ **workbench**（page/code full-HF；doc/draw + 长尾路由 runs[runId]/artifacts/agent 子路由 chrome-only）—— 编辑器/画布/SSE 流式核保留，live 验证画布渲染、console 0
- ⬜ **仅余**：login 金色手写体 logo **PNG 素材**（需换图非 CSS，可用出图工具出黑/中性版）；重型 viz tab 内核（graph 画布/explorer/query —— 已被详情 SHELL 框住，刻意保留专用交互，HF 本身也保留专用 UI）

## 收口结论
全项目"该长成 HF 样子"的页面（首页/列表/枢纽/配置/认证/详情框架/详情编辑器 chrome）已**系统性 HF 化并 live 验证**；legacy 页查实为 redirect 予以保留；专用编辑器/可视化保留特化内核但 chrome 与全站一致。从"幼稚简陋"升到 HF 级一致审美。共 ~15 commit、11 个 Codex 批次（4 次双路并行）、每批 Claude 亲审+build+puppeteer 截图+console 0 门禁。
