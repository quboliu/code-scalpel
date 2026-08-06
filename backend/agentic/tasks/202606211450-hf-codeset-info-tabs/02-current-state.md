# 现状分析

## 已读文件

- `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx`：详情页外壳，已提供实体头、一级 tab nav、内容宽度和 full-content 判断。本任务不修改。
- `web/app/src/app/(dashboard)/codesets/[id]/_components.tsx`：artifact/studio 相关共享组件。本任务只参考，不修改。
- `web/app/src/app/(dashboard)/codesets/page.tsx`：HF 化金标准列表页，使用 `PageHeader`、`FilterRail`、`AssetGrid`、`AssetCard`、`CardSkeleton`、`EmptyState`、`Tag` 风格。
- `web/app/src/components/hf/*`：可复用 HF 设计系统组件。
- `docs/hf-design-system.md`：确认亮底、去金、密排、功能不丢的设计契约。
- `_reference/hugging-face-clone/app/datasets/`：参考 datasets 列表、filter、tab 的密度、圆角和黑色 active 状态。

## 页面现状

### Catalog

`catalog/page.tsx` 是图数据库实体 catalog。现有功能包括：

- 拉取 summary 类型计数，自动选中第一类。
- 类型侧栏筛选。
- 搜索实体、分页。
- 实体表格选择。
- 右侧实体关系详情面板。

问题：视觉仍偏 shadcn 默认和局部旧主题，错误/空态/骨架未使用 HF 组件，按钮和表格密度不统一，部分文案只有英文。

### Lexicon

`lexicon/page.tsx` 是术语册表格页。现有功能包括：

- concept/symbol tab。
- scope 层级切换、scope_ref 分组选择。
- query/domain 筛选。
- Markdown/CSV 导出。
- 项目级预览展开/收起、分页。
- evidence 文件链接。

问题：文案主要为中文，未按 locale 切换；侧栏、筛选条、表格和空态仍偏默认风格。

### Insights

`insights/page.tsx` 是图数据库洞察信息页。现有功能包括：

- summary 数字卡。
- hot packages/functions/entry functions/files。
- cross-package calls 表格。
- cyclic dependencies 列表。

问题：卡片和表格可读但与 HF 密度/边框/中性色不够一致；热点色有橙/琥珀倾向，需要收敛为中性色和语义色，不形成金色主题。

### Profile

`profile/page.tsx` 是性能 profile 上传和热点表页面。现有功能包括：

- 拉项目和 profile 列表。
- 上传 pprof 文件。
- 自动选择第一个 profile。
- 切换 profile。
- 热点函数表和热度条。
- 无数据空态。

问题：页面内又有 breadcrumb，与外壳重复；卡片和按钮未完全 HF 化；热度条使用黄/橙色，需要去金。

### Analysis

`analysis/page.tsx` 是分析控制台，多面板交互而非大型画布/编辑器。现有功能包括：

- 左侧面板切换：overview/deps/callers/quality/concurrency/snapshots。
- 各面板独立 query。
- 依赖包选择、调用链输入和方向切换。
- 多个表格/列表展示。

问题：视觉密度和容器风格与新 shell 不一致；使用黄色循环依赖和复杂度状态；存在未使用 import 的历史问题。本任务只做 presentation/chrome 级重整，不改变查询和交互。

## 调用链与数据路径

- 页面通过 `useParams()` 读取 `[id]`。
- 数据统一来自 `api.graph.*`、`api.lexicon.*`、`api.profile.*`、`api.projects.get`。
- 操作型行为包括 `api.profile.upload`、`api.space.content` 下载导出。
- 所有状态都在页面本地 `useState` 管理。

## 上下游影响

- 上游：API 返回结构不变。
- 下游：用户在五个 tab 的浏览、筛选、上传和导出流程不应变化。
- 视觉：详情页外壳已经统一，本任务只让内部内容与外壳协调。

## 已知限制

- 用户禁止运行 docker/build/npm，因此本任务无法执行 Next.js build 或 dev screenshot。
- 只能通过静态审查、局部命令和改动范围核对来降低风险。
