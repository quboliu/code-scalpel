# 03 方案设计

## 1. 候选方案

| 方案 | 内容 | 优点 | 风险 | 结论 |
| --- | --- | --- | --- | --- |
| A. 全量重写三页 | 把详情页也改成新结构，重写编辑区/侧栏 | 视觉统一最彻底 | 极易破坏编辑、渲染、保存；违背用户“不要重写核心” | 不采用 |
| B. 详情页 chrome-only + 旧入口保持重定向 | 只替换页头、工具条、区块、空态、骨架和中性色；保留核心编辑组件与 handler | 功能风险最低，符合“借皮不借骨” | 细节页核心区域视觉不会彻底重构 | 采用 |
| C. 恢复 `analysis-templates` 独立列表 | 新建或复原旧分析模板列表 | 表面满足“full HF” | 破坏已并入 `/skills` 的产品决策和历史兼容 | 不采用 |

## 2. 最终方案

采用方案 B。

### 2.1 `diagram-sets/[id]`

- 引入 `PageHeader`、`Tag`、`EmptyState`、`CardSkeleton`。
- 外层改为 `mx-auto max-w-7xl px-4 sm:px-6 lg:px-8`，与金标准列表页保持一致。
- 页头改为 HF 式标题 + meta tags + 右侧 actions：
  - 返回图列表。
  - 添加到 Codeset。
  - 保存存档/确认保存/取消。
- 内置状态改为 neutral tag，移除 amber。
- Source/Preview/Parameters/Checkpoints 区块统一 `rounded-xl border border-black/[0.07] bg-white shadow-sm`。
- 保留：
  - `GraphRenderer`
  - `ParamPanel`
  - `ParadigmBindingStatus`
  - `saveMutation`
  - `bindMutation`
  - `handleRestore`
  - `canEdit` 权限控制

### 2.2 `doc-collections/[documentId]`

- 引入 `PageHeader`、`Tag`、`EmptyState`、`CardSkeleton`。
- owner 与非 owner 两条返回分支都统一为 HF shell。
- 只读页：
  - HF header 展示标题、只读 tag、更新时间/字数。
  - 标签使用 `Tag`，空文档使用 `EmptyState`。
- owner 页：
  - 顶部改为 `PageHeader` + 右侧 read/edit segmented control + 保存状态。
  - 标题输入保持原行为，只调整中性边界和密度。
  - AI 建议按钮去 amber，改 neutral/black 风格。
  - 阅读空态使用 `EmptyState`。
  - `MarkdownSourceEditor` 不改。
- `DocSideModules` 作为该页右侧功能 chrome：
  - 中性边框/背景/按钮。
  - 运行按钮黑主按钮。
  - 空状态更接近 HF。
  - 保留所有展开、预览/编辑、运行、清空、保存逻辑。

### 2.3 `analysis-templates`

- 保持 `redirect('/skills')`。
- 只更新注释，明确 HF 视觉面由 `/skills` 承载；不恢复旧列表，不新增请求。

## 3. 实施切片

1. 文档切片：完成 01/02/03 和命令记录。
2. 图详情切片：HF 页头、状态、区块、去金；不碰编辑/渲染/保存核心。
3. 文档详情切片：HF 页头、只读/owner chrome、空态、去金；不碰 editor 核心。
4. 右侧模块切片：仅样式收敛，保留 handlers。
5. 旧入口切片：更新注释，保持 redirect。
6. 验证切片：静态搜索确认无 amber/yellow/gold；人工检查 imports/handler 未删；记录未跑 build/npm/docker。

## 4. 接口/数据结构变更

- 无。

## 5. 兼容性

- 历史 `/analysis-templates` 继续跳转 `/skills`。
- 非 owner 文档只读逻辑不变。
- builtin / 非 owner 图的只读逻辑不变。
- 中英文文案继续以内联 `locale === 'zh'` 分支保留。

## 6. 回滚方案

- 本任务仅前端样式层修改，可按文件回退：
  - `diagram-sets/[id]/page.tsx`
  - `doc-collections/[documentId]/page.tsx`
  - `DocSideModules.tsx`
  - `analysis-templates/page.tsx` 注释

## 7. 验证方案

- 不运行 Docker、build、npm，遵守用户硬约束。
- 执行静态检查：
  - 搜索目标文件是否仍有 `amber`/`yellow`/`gold`。
  - 搜索核心 handler/API 调用是否仍存在。
  - 查看 git diff，确认无无关页面和全局样式修改。
- 交付时明确：编辑器/画布核心保持 intact，构建和截图由 reviewer 执行。
