# 04 - 验证与测试记录

## 文档信息
- Task ID: 202605221327-space-module-redesign
- 日期：2026-05-22
- 目标：修复阻塞 A1–A9 后补齐验证闭环

## 1. 构建与静态检查

1. `cd web/app && npx tsc --noEmit`：✅ 通过（0 误）
2. `export PATH=$PATH:/usr/local/go/bin && go build ./...`：✅ 通过（0 误）
3. `npm run build`：⚠️ 未通过（环境只读文件系统导致 Next.js 清理 `.next/standalone/node_modules/.package-lock.json` 失败：`EROFS`）

## 2. 测试

- A7 Markdown 往返测试：`npm test -- --run src/__tests__/space/markdown-roundtrip.test.ts`：✅ 通过（8/8）
- `npx jest --testPathPattern='space/markdown-roundtrip'`：⚠️ 未执行通过（`EROFS`：`~/.npm/_cacache` 无法写入）
- B2 后端单元测试：`go test -count=1 ./pkg/api/space/...`：✅ 通过（9 个测试，含 14 个 `CleanSpacePath` 子测试），覆盖：
  - `cleanSpacePath` 路径安全（穿越/反斜杠/控制字符/空值拒绝）
  - `isSubPath` 子路径判定（含 `a/b` 与 `a/bc` 这类常见误判）
  - `likeSubtreePrefix` LIKE 注入防御（`%` / `_` / `\` 转义）
  - `isSystemItem` / `ensureNoSystemItems` 子树系统文件保护（codex 评审 #3 回归）
  - `inferFileKind` 所有扩展名映射（含 drawio/excalidraw/d2）
  - `uploadContentForKind` 文本/base64 分支与 utf-8 校验
  - `DeleteItem` 子树含系统文件时整体拒绝（事务回滚验证）
  - `DeleteItem` 乐观锁冲突返回 `ErrRevisionConflict`（codex 评审 #5 回归）
  - `RenameItem` 拒绝把目录移入自身子树（`ErrInvalidPath`）

## 3. 症状级验证（未完成）

说明：本轮未启动应用服务并做真实 UI 端到端操作。

未执行（待补）：
- 七类文件操作的保存/刷新/编辑链路（markdown/csv/drawio/d2/graphviz/image/svg）
- 拖拽移动（DnD）目录重放与冲突场景回归
- 并发 rename/delete 的 `space_conflict` 提示
- 上传到目录路径拼接后的回显与树刷新

## 4. 失败项与待处理

- `go build`、`tsc` 已通过；`npm run build` 与 `npx jest` 在当前运行环境受限于只读文件系统，无法完成（已用 `npm test`/vitest 跑通替代）。
- 症状级验证条目待下一轮在可操作环境执行。

## 5. B 系列建议修复增量（本轮 orchestrator 亲修）

| # | 建议 | 状态 | 落地 |
| --- | --- | --- | --- |
| B1 | DeleteItem / Rename overwrite 软删级联 revisions | ✅ | `internal/models/project_space.go` 给 `ProjectSpaceRevision` 加 `DeletedAt`；`pkg/api/space/service.go` 新增 `cascadeSoftDeleteRevisions` 并接入 DeleteItem 与 rename overwrite 分支 |
| B2 | 后端 DeleteItem / RenameItem 单元测试 | ✅ | `pkg/api/space/service_test.go` 新增，9 测试全过 |
| B3 | CSV 表格大文件无虚拟化 | ✅ | `CsvEditor.tsx` 改为最多渲染 500 行并显式告知截断 |
| B5 | ImageViewer SSR Hydration Mismatch | ✅ | `ImageViewer.tsx` 改用 `mounted` 守卫，SSR 与首次客户端渲染保持一致 |

剩余低优先级建议（B4 / B6 / B7 / B8 / B9 / B10）按 `_review-consolidated.md` 列表延后。
