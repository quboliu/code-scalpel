# 02 现状分析

## 文档信息

- Task ID: 202606211237-hf-codesets-foundation
- 需求标题: HF 化 codesets 金标准基础组件与页面重构
- 日期: 2026-06-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/codesets/page.tsx`
- 关键服务: `api.projects.list()`
- 关键页面: `/codesets`
- 配置位置: 无新增配置；Tailwind 配置已有 `primary`、`shadow-hf` 等 token。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `docs/hf-design-system.md` | HF 化设计契约 | 否 |
| `_reference/hugging-face-clone/app/datasets/ContentLayout/DatasetCard.tsx` | 参考卡片结构 | 否 |
| `_reference/hugging-face-clone/app/datasets/TabsLayout/index.client.tsx` | 参考左侧过滤 rail | 否 |
| `_reference/hugging-face-clone/app/datasets/ContentLayout/DatasetsHeader.tsx` | 参考页头/工具条密度 | 否 |
| `_reference/hugging-face-clone/ui/components/Button/Button.tsx` | 参考 CVA 按钮变体 | 否 |
| `_reference/hugging-face-clone/tailwind.config.js` | 参考 Tailwind token | 否 |
| `_reference/csghub/frontend/tailwind.config.js` | 参考灰阶/语义色 | 否 |
| `web/app/src/app/(dashboard)/codesets/page.tsx` | 当前 codesets 页面 | 是 |
| `web/app/src/lib/lang-color.ts` | 语言色点 | 否 |
| `web/app/src/lib/tag-color.ts` | 稳定 tag 色 | 否 |
| `web/app/src/components/ui/button.tsx` | 当前 Button 原语 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户访问 /codesets
  -> useQuery(['projects'], api.projects.list)
  -> projects 全量列表
  -> useMemo 计算语言/可见性/来源 facet 计数
  -> query + selectedLangs + selectedVis + selectedSource + sort 生成 filtered
  -> grid/list 渲染并通过 Link 跳转 /codesets/{id}
```

### 2.2 关键调用说明

- `api.projects.list()` 是唯一数据入口，本次不改变 queryKey 和 queryFn。
- 语言 facet 以 `p.language || UNKNOWN_LANG` 分桶。
- 可见性 facet 固定为 public/private；来源 facet 固定为 git_url/zip_upload。
- 搜索在 `name`、`description`、`language` 中做小写包含匹配。
- 排序支持 `updated`、`created`、`name_asc`、`name_desc`。
- `viewMode` 支持 grid/list，并通过 `localStorage['codesets.view']` 持久化。

## 3. 当前实现机制

### 3.1 功能行为

- 加载态显示页面骨架。
- 错误态显示 destructive 风格错误框。
- 页头显示 `projects.title`、过滤后数量/总数和 `layout.newProject`。
- 左侧 facet 在大屏固定显示；窄屏通过筛选按钮展开。
- 已选筛选项显示 chip，可逐项移除或清除全部。
- 空态区分"没有任何项目"和"过滤无结果"，前者提供创建入口。
- 网格卡片和列表行都链接到 `/codesets/{project.id}`。

### 3.2 关键逻辑

- 当前页面把筛选 UI、卡片 UI、列表行 UI 都定义在同一个文件内。
- 卡片使用 `langColor(project.language)` 和 lucide icon 表示语言、来源、可见性、更新时间。
- 页面已引入 `Badge`、`Button`、`Skeleton`、`DropdownMenu` 等 UI 原语。

### 3.3 已有保护/约束

- `useEffect` 延迟读 localStorage，避免 SSR 环境访问 window。
- `useMemo` 避免每次 render 重算 facet 和 filtered。
- i18n 通过 `useI18n()`、`t()` 和 `locale === 'zh'` 分支实现。

## 4. 已知问题

- 共享 HF 组件尚不存在。
- 页面内部 `FacetGroup`、`FacetItem`、`CodesetCard`、`CodesetRow` 不能被其他页面复用。
- 当前卡片更偏 GitHub repo 风，未完全匹配 `docs/hf-design-system.md` 的 AssetCard anatomy：类型图标/类型标签/右侧更新时间、标题、描述、tag 行、footer。
- 当前页面外层缺少统一的 `mx-auto max-w-7xl px-4 sm:px-6 lg:px-8` shell。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- React client page。
- 新共享组件目录 `web/app/src/components/hf/`。

### 5.2 相关接口

- `Project` 类型字段: `id`、`name`、`description`、`visibility`、`source_type`、`language`、`created_at`、`updated_at`。

### 5.3 相关配置

- Tailwind 已有 `primary`、`foreground`、`muted`、`border`、`card` token；无需新增配置。

### 5.4 相关表结构 / 存储结构

- 无数据库或存储结构变更。

## 6. 上下游影响

### 6.1 上游依赖

- API 返回字段必须维持当前契约。
- `langColor`、`tagColor`、`formatDate` 和 `cn` 继续可用。

### 6.2 下游影响

- 后续页面可复制 `/codesets` 的组件组合方式。
- 若组件 props 设计过窄，会影响后续 diagram/doc/skill 资产列表迁移。

## 7. 现状结论

- 当前方案是否满足需求: 部分满足。功能完整，但设计系统组件未沉淀，卡片 anatomy 和页面骨架需要收敛。
- 主要缺口: 新增共享 `hf/` 组件，并将 `/codesets` 切换到这些组件。
- 后续设计重点: 保持业务状态和筛选逻辑原样，只替换展示结构；组件要 props 驱动、低耦合、可复用。
