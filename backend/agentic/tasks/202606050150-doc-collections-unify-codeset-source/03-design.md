# 03 方案设计

方案 A：合并进同一网格 + 来源筛选（用户选定）。

## 变更（仅 page.tsx）

### 1. import
新增 lucide `FolderGit2`（codeset 来源图标）。

### 2. state
`const [sourceFilter, setSourceFilter] = useState<'all'|'builtin'|'codeset'>('all')`

### 3. 统一 feed memo（替换 `documents` memo）
构造 `FeedEntry`：
```
type FeedEntry =
  | { kind:'doc'; key; doc:DocumentItem; updatedAt; pinned }
  | { kind:'codeset'; key; file:SpaceFileItem; updatedAt }
```
- sourceFilter≠'codeset'：内置文档过滤（activeTags + search）入列。
- sourceFilter≠'builtin' 且 activeTags 为空：codeset 文件过滤（search 按 name）入列。
- 排序：置顶（仅 doc）在前，其余按 `updatedAt` 字符串倒序（后端 RFC3339，字典序即时间序）。

空态判 `feed.length===0`；map 改 `feed.map(entry => ...)`，按 kind 分支。

### 4. promote mutation 上移到主组件
`api.space.promoteFile`，成功 invalidate `doc-flat` + `space-my-files-markdown`，跳转新文档。

### 5. 来源下拉（工具条，仅当 `spaceMarkdownFiles.length>0` 显示）
`DropdownMenu` 按钮（样式仿 Tags 下拉）：全部 / 内置文档 / 来自 codeset；当前非'all'时按钮高亮。

### 6. 新组件
- `CodesetFileCard`（grid）：复用 DocCard article 外壳；左上中性图标块放 `FolderGit2`；标题=file.name；来源徽标行（`FolderGit2` + `codeset` + 项目名）；footer 日期 + file_kind；右上 promote 按钮（markdown，hover 出现）；点卡 → 在 codeset 打开。
- `CodesetFileRow`（list）：仿 DocListItem 行；图标块 + 文件名 + 来源徽标 + 日期 + promote。

### 7. 删除
移除 `<SpaceFilesSection>` 渲染与组件定义（被取代）。

## 兼容性 / 回滚

只动展示层与前端过滤；不改 API/数据。codeset 文件原有「打开/提升」动作等价保留。`git revert` 可回滚。

## 验证

tsc + next build；frontend-verify live `/doc-collections`：三档来源筛选切换正确、codeset 卡同款且有来源徽标、promote 可用、console error=0、量化无残留旧紧凑卡。
