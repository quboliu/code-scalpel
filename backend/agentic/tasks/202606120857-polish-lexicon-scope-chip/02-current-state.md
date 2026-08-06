# 02 现状分析

## 文档信息

- Task ID: 202606120857-polish-lexicon-scope-chip
- 需求标题: 术语册 scope 三层显式切换
- 日期: 2026-06-12
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx`
- API wrapper: `web/app/src/lib/api.ts`
- 后端查询契约: `pkg/api/artifact/handler.go`、`pkg/api/artifact/service.go`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/lexicon/page.tsx` | 术语册页面、scope 树、列表、下载、状态条 | 是 |
| `web/app/src/lib/api.ts` | `api.lexicon.list` 已支持 `scope` 参数 | 否 |
| `web/app/package.json` | 确认 build 命令 | 否 |

## 2. 当前数据流 / 调用链

```text
用户进入 /codesets/[id]/lexicon
  -> React Query 调用 api.lexicon.list(projectId, filters)
  -> GET /projects/:id/lexicon
  -> 页面用返回 terms 渲染左侧 scope 树与右侧表格
```

## 3. 当前实现机制

### 3.1 功能行为

- 页面有产物状态条、概念术语 / 符号册 tabs、MD/CSV 下载、搜索、概念 domain 过滤、表格、分页、证据链接。
- `ScopeTree` 直接从当前页 `terms` 按 `scope_ref || scope` 聚合分组。
- 当前列表查询只传 `scope_ref`，没有传 `scope`。

### 3.2 关键逻辑

- `entryKind` 控制概念术语与符号册。
- `page` 与固定 `PAGE_SIZE=50` 控制分页。
- `query`、`domain`、`scopeRef` 作为 query key 和 API 参数。
- `facets.scopes` 目前后端返回的是 scope 类型列表，不是 scope_ref 分组列表。

### 3.3 已有保护/约束

- API wrapper 已支持 `scope?: string`，无需新增前端 API 类型。
- 后端 `ListLexicon` 已读取 `scope`、`scope_ref`、`entry_kind`、`domain`、`q`。
- 后端排序为 `scope ASC, scope_ref ASC, term ASC`，无重要度字段。

## 4. 已知问题

- scope 树把项目级和模块/文件级混排，项目级入口不突出。
- scope 树基于当前页 `terms` 聚合，受分页和已选 `scope_ref` 影响，切换具体模块后树可能只剩单个分组。
- 项目级没有收敛展示，数据多时表格首屏负担大。

## 5. 与本次需求相关的内容

- 相关模块: 术语册页面单文件。
- 相关接口: `GET /projects/:id/lexicon` 既有查询参数。
- 相关配置: 无。
- 相关表结构 / 存储结构: 无变更。

## 6. 上下游影响

- 上游依赖: 后端 lexicon list 接口正确响应 `scope` 与分页。
- 下游影响: 仅影响术语册页面展示；导出与状态条继续使用原接口。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 缺少三层显式切换、缺少项目级默认入口与收敛展示、scope 分组受当前页影响。
- 后续设计重点: 增加 `activeScope` 状态、列表请求带 `scope`、用独立分组查询支持左侧树、项目级默认 40 条并可展开。
