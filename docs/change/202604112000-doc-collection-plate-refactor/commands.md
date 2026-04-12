# 命令与工具记录

## 文档信息

- Task ID: 202604112000-doc-collection-plate-refactor
- 日期: 2026-04-12

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `mkdir -p docs/change/202604112000-doc-collection-plate-refactor` | 创建任务目录 | ✅ |
| 2 | `gh api repos/udecode/plate` | 调研 Plate GitHub 活跃度 | ✅ 16.1k stars, 2026-04-11 活跃 |
| 3 | `npm view @udecode/plate peerDependencies` | 验证 Plate React 18 兼容性 | ✅ react>=18.0.0 |
| 4 | `npm view @udecode/plate@latest version` | 确认最新版本 | ✅ 49.0.0 |
| 5 | `git rm -r web/app/src/components/{doc-editor,doc-links,codeset-context,extraction-viewer}` | 删除前一轮 Tiptap 代码 | ✅ 30+ 文件移除 |
| 6 | `npm uninstall @tiptap/*（22 个包）+ lowlight` | 卸载旧依赖 | ✅ |
| 7 | `npm install @udecode/plate@^48 + plate-core/basic-elements/basic-marks/heading/list/link/code-block/horizontal-rule/block-quote/markdown/common + slate + slate-react + slate-history + slate-hyperscript` | 装 Plate v48（初次因 slate peer 版本冲突失败，改为不固版本成功） | ✅ Plate 48.0.5 |
| 8 | `npx tsc --noEmit` | 前端类型检查 | ✅ 清洁 |
| 9 | `go build ./...` | 后端编译 | ✅ 清洁 |
| 10 | `cd deployments && docker compose build server && up -d server` | 重建并重启后端 | ✅ AutoMigrate 创建 document_collections / documents 两张表 |
| 11 | 13 条 curl 用例全流程 API 自测（见 `04-verification.md` 表格） | E2E 验证 | ✅ 13/13 通过 |
