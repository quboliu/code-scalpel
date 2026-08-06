# commands —— 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep SpaceFileItem / Read api.ts | 摸清 codeset 文件字段 | 仅 id/project/name/file_kind/updated_at，无 tags/字数 |
| 2 | Read page.tsx（toolbar/grid/DocListItem/SpaceFilesSection） | 摸清渲染与可复用件 | 确认 |
| 3 | AskUserQuestion | 选统一方案 | 用户选「合进同一网格 + 来源筛选」 |
| 4 | Edit ×7 | 加 FolderGit2 import / sourceFilter state / feed memo / promote mutation / 来源下拉 / feed map 分支 / 新 CodesetFileCard+Row 取代 SpaceFilesSection | 成功 |
| 5 | `npx tsc --noEmit` | 类型检查 | exit 0 |
| 6 | `docker compose build frontend` | 重建（next build 门禁，与 diagram 任务合批） | 见 04 |
| 7 | frontend-verify 截图 `/doc-collections`（三档来源筛选 + grid/list） | 症状级验收 | 见 04 |
