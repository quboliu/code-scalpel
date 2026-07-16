# 01 需求分析：范式镜像空间（范式为主体的浏览视图）

- **task-id**：202607160057-paradigm-mirror-space
- **任务级别**：A（纯前端功能开发，多文件改动，不动后端与数据库）
- **需求来源**：2026-07-16 用户对话 + AskUserQuestion 四项决策

---

## 一、背景

1. 202607142230-paradigm-bilink-redesign 已把统一范式（Paradigm，双链模型）在后端做成一等公民：横跨 codeset / document / diagram 三类资产，多态 join 表双向绑定，双向列表端点齐全。
2. 但前端呈现层没跟上：用户可以正常浏览 codesets / 文档 / 图片的**实例**，却无法以同样的方式浏览它们的**范式**。范式货架 `/paradigms` 因「反摆设」原则刻意不上导航，全仓零外部链接指向，实际成了「藏起来的公民」。
3. 用户诉求原话：在实例浏览页上提供一个入口，「一点击，立刻就好像进入了另一个空间，在这个页面空间中，一个个 codesets 的不同范式是主体，然后每个范式关联着具体的实例。文章、图片也是一样」。

## 二、用户决策（2026-07-16 AskUserQuestion 定案）

| 决策点 | 裁决 |
| --- | --- |
| 翻转入口形态 | **视图翻转开关**：三个实例列表页顶部「实例 ⇄ ✦范式」切换，点击后同一页面空间翻转为该类资产的范式空间，独立 URL 可直达、可回切 |
| 空间内实例呈现 | **卡片网格＋展开**：范式卡片网格（与现有货架同构），每卡带绑定数徽章，点击展开内嵌实例列表直达实例页 |
| 旧图范式系统处置 | **废弃收编，不做适配层**：汲取旧范式（engine-bound DiagramTemplate 等）有价值的内容，融合进统一范式体系，然后彻底丢弃旧系统。不搞双轨长期共存 |
| 顶层导航 | **暂不上顶导**：入口跟随资产语境（三个列表页的翻转开关即常驻入口） |

## 三、目标与非目标

### 目标（本任务 = 第一批，纯前端）

1. 三个实例列表页（`/codesets`、`/doc-collections`、`/diagram-sets`）统一加「实例 ⇄ ✦范式」翻转开关，共享同一个组件。
2. 新增按资产类型分空间的范式空间页：`/paradigms/codeset`、`/paradigms/document`、`/paradigms/diagram`——范式为主体的卡片网格，卡片可展开内嵌绑定实例列表并直达实例页；支持圈选融合（与货架对等）。
3. 翻转对称：空间页上同一开关可切回对应实例列表页。
4. 补齐三角缺口：`/doc-collections/[documentId]` 文档详情页挂 ParadigmSoulStrip 灵魂条（三类资产里唯一没挂的）。
5. 与现有 `/paradigms` 货架、范式详情页（BacklinksPanel）、draft / fuse 动线无缝衔接，共享取数与水合逻辑，不复制粘贴。

### 非目标（第二批另立 P 级任务，见 03-design「后续批次」）

1. **不在本任务执行旧系统收编**：旧图范式（diagram_templates）与写作范式（document_templates）的内容迁移、绑定语义对等、消费路径切换、表/路由/UI 删除，属于破坏性数据迁移，必须另立 P 级任务（风险评估 + 回滚 + 灰度 + 监控）。本任务期间 diagram-sets 页的旧「图范式」Tab **原样保留**（strangler 保留期 = 补对等窗口，对等才许 cutover）。
2. 不动后端：所需端点（`GET /paradigms?target_kind=`、`/paradigms/:id/links`、`/paradigms/by-asset`）全部现成。
3. 不上顶层导航（用户裁决暂不上；后续想升随时可加，需补 ModuleIconId 类型 + nav 图标映射）。
4. 不做 `table` 类型的空间页（target_kind 插槽未有实例页，无翻转对象）。

## 四、用户故事

1. 我在 `/codesets` 浏览项目实例，点一下「✦范式」，页面翻转成 codeset 范式空间：一张张范式卡片是主体（分层架构范式、CQRS 范式……），每张卡片展开就能看到「哪些项目是按这个章法建的」，点实例直达项目页。
2. 我在范式空间圈选两个相近的范式，点「融合」，走现有融合画布产出新范式。
3. 我在文档详情页顶部能看到这篇文档挂着的范式灵魂条（与 codeset 工作区、图详情页对等）。
4. 我从范式空间点「实例」切回，回到熟悉的实例列表，来去自由，两个空间互为镜像。

## 五、输入输出

- **输入**：现有统一范式 API（list / listLinks / listByAsset）、三类实例资产 API（标题水合）。
- **输出**：三个范式空间页 + 共享翻转开关组件 + 文档详情页灵魂条；无新增后端数据。

## 六、影响范围

- `src/modules/paradigms/`（新增 space 页面实体 + manifest appRoutes 声明）
- `src/app/(dashboard)/paradigms/{codeset,document,diagram}/page.tsx`（薄壳）
- 三个实例列表页工具栏（codesets / doc-collections / diagram-sets）
- `src/components/paradigms/`（共享翻转开关、卡片展开、水合逻辑抽取）
- `src/app/(dashboard)/doc-collections/[documentId]/`（挂灵魂条）
- i18n `paradigms.*` 命名空间

## 七、约束与风险

- **约束**：改动不触后端；`/paradigms/[id]` 动态段与新静态段（codeset/document/diagram）并存，Next.js 静态段优先，范式 id 为 UUID 无冲突。
- **风险 R1**：范式数量随自动抽取近似逐资产增长，空间页必须沿用货架的分页/懒加载习惯，卡片展开才拉 links，避免 N+1 全量水合。
- **风险 R2**：diagram-sets 页已有旧「图范式」Tab，新翻转开关并存期间概念易混淆——UI 文案区隔（旧 Tab 是生成模板工作台），第二批收编后旧 Tab 删除。
- **回滚**：纯前端提交，git revert 即回滚，无数据迁移。

## 八、验收

1. 三个实例列表页可见统一的「实例 ⇄ ✦范式」开关；点击进入对应范式空间，URL 可直达；空间页可切回。
2. 空间页范式卡片带绑定数，展开可见绑定实例并可跳转实例页；圈选融合可用。
3. 文档详情页灵魂条出现且行为与 codeset / diagram 详情页一致。
4. `npm run gate` 绿；frontend-verify 打真实部署栈截图 + DOM 量测 + console error 门禁通过（走用户实际路径：登录 → 列表页 → 翻转 → 展开 → 跳实例 → 切回）。
