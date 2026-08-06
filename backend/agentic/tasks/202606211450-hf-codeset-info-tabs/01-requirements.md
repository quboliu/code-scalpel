# 需求分析

## 背景

Code Scalpel 的 codeset 详情页已经有新的 HF model-detail 外壳，包含实体头和一级 tab 导航。本任务只处理若干已有 tab 的内部内容，使其视觉语言向 Hugging Face 风格收敛。

## 目标

- 将以下页面的内层内容改为 HF 化展示：`catalog`、`lexicon`、`insights`、`profile`、`analysis`。
- 复用 `web/app/src/components/hf/` 设计系统，包括 `Tag`、`EmptyState`、`CardSkeleton`、HF 密度、中性色、黑色主按钮。
- 保留所有数据获取、筛选、导出、分页、展开/收起、选择、上传、链接和交互行为。
- 保持中英双语展示，不把已有功能性文案退化为单语。

## 非目标

- 不修改 codeset 详情 shell：`layout.tsx` 和共享 `_components.tsx`。
- 不修改全局样式、其他页面、API 层、路由结构或业务数据结构。
- 不新增功能，不调整接口契约，不重写复杂交互核心。
- 不运行 docker、build、npm，也不提交 git commit。

## 用户故事

- 作为代码集浏览者，我希望在 Catalog、Lexicon、Insights 等 tab 中看到更接近 HF 的密排信息卡、列表和表格，同时原有搜索、筛选、分页和详情展开都还能使用。
- 作为代码集维护者，我希望 Profile 上传和热点查看仍然可用，但页面视觉和新的 codeset 详情 shell 保持一致。
- 作为审查者，我希望每个 tab 的改动范围可控，能够逐页部署截图验证，不需要担心 shell 或业务逻辑被改动。

## 输入输出

- 输入：现有五个 tab 页面、HF 设计系统、金标准 codesets 列表页、HF clone datasets 参考。
- 输出：五个页面的 presentation-only 代码改动，以及任务文档和验证记录。

## 影响范围

- 预期只影响：
  - `web/app/src/app/(dashboard)/codesets/[id]/catalog/page.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/insights/page.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/profile/page.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/analysis/page.tsx`
- 不影响详情页外壳、其他 tab、后端接口和数据库。

## 约束

- 借皮不借骨：只套用 HF 视觉语言，不搬 HF 数据结构。
- 亮底基调、去金：主操作使用黑色 primary，不使用金色/琥珀色主题。
- 保留功能：所有 query/mutation/state handler、链接、表格列、筛选、分页和导出都不能删除。
- 可视化或编辑器核心若存在，只能调外围 chrome；本次初步判断这些页面没有大型画布编辑器，但 `catalog` 和 `analysis` 有较多交互列表，改动会限于容器、工具栏、表格和状态表现。
- 用户明确禁止运行 docker/build/npm、禁止 commit。

## 风险

- 多页面 TSX 手工改动可能引入未使用 import 或类型错误。
- 表格和长路径文本在窄屏可能溢出，需要保留横向滚动或 truncate。
- 交互页如果改动 DOM 层级过大，可能影响 scroll 区域或右侧详情面板。

## 验收标准

- 五个目标页面均完成 HF 化内层内容调整。
- 原有功能点没有删除：数据获取、过滤、导出、上传、分页、展开/收起、详情面板、面板切换均保留。
- 页面使用中性边框、白/浅灰背景、黑色主按钮、密排卡片和表格。
- 中英文文案保留或补齐。
- 不修改 shell 文件，不运行用户禁止的命令，不提交。
