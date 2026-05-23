## 1. 需求分析摘要
- 按你给定的 A1–A9 列表执行，不引入额外功能范围。
- 强制保持文件改动在指定模块，`draw`、`MarkdownView`、`_components/outline`、`_components/states` 均未改。
- 不切分支、不碰 `main`、不 `git commit`，当前结果保持工作区改动。

## 2. 现状分析摘要
- `SpaceShell + SpaceToolbar + SpaceTree/SpaceTreeNode + use-space-file + use-space-tree + DiagramEditor + MarkdownEditor` 是可直接串起 A1/A2/A3/A6/A7/A4/A5 的关键链路。
- 已确认 `api.space` 的 `rename/delete/upload` 与 `expected_revision_id` 签名已经可用（`api.ts` 已支持），前端仅需透传并接线。
- 未改 `MarkdownView/outline/states/draw`，仅在上述允许文件内做局部改造。

## 3. 设计方案摘要
- 采用你给的具体行为实现：
  - A1/A6：在 `SpaceToolbar`、`SpaceShell`、`MarkdownEditor` 及 `use-space-file` 中接入“保存”入口与草稿同步。
  - A2/A3/A5/A8/A9：通过 `SpaceShell` 作为控制层完成冲突传参、DnD move、上传路径拼接、文档更新。
  - A4：`DiagramEditor` 对 drawio 空内容注入 defaultSource、d2 使用 normalize。
  - A7：新增 `web/app/src/__tests__/space/markdown-roundtrip.test.ts`。
- 结果可验证方式：
  - 代码级：`tsc`、`go build`。
  - 行为级：黄金测试 + 构建脚本 + 尝试的 Jest（环境受限说明）。

## 4. 实施内容
- 变更文件
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceToolbar.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-tree.ts`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceTree.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceTreeNode.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceSidebar.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/DiagramEditor.tsx`
  - `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`
  - `web/app/src/__tests__/space/markdown-roundtrip.test.ts`（新增）
  - `docs/change/202605221327-space-module-redesign/04-verification.md`（新增）
  - `docs/change/202605221327-space-module-redesign/05-delivery.md`（追加实施闭环增量）
  - `docs/change/202605221327-space-module-redesign/commands.md`（按任务命令补录）
- A1–A9 状态
  - A1：✅ 完成（保存按钮 + `SpaceShell` 透传 + `Ctrl/Cmd+S`）
  - A2：✅ 完成（rename/delete 增量 `expected_revision_id`，冲突提示）
  - A3：✅ 完成（文件拖拽 + 目录 drop + `onMove`）
  - A4：✅ 完成（drawio 空内容 defaultSource，d2 normalize）
  - A5：✅ 完成（上传路径拼接为 `parentPath/fileName`）
  - A6：✅ 完成（`useEffect` 依赖改 `draft`）
  - A7：✅ 完成（新增 gold test）
  - A8：✅ 完成（新增 04 文档）
  - A9：✅ 完成（05 追加实施闭环增量、B系列待办与可发布性）

## 5. 验证结果
- `cd web/app && npx tsc --noEmit`：✅ 零错误
- `export PATH=$PATH:/usr/local/go/bin && go build ./...`（repo 根）：✅ 零错误
- `npm run build`：⚠️ 未通过（环境 EROFS，Next.js 清理 `.next/standalone/node_modules/.package-lock.json`）
- `npx jest --testPathPattern='space/markdown-roundtrip'`：⚠️ 未通过（环境 EROFS，`~/.npm/_cacache` 只读）
- `npm test -- --run src/__tests__/space/markdown-roundtrip.test.ts`：✅ 通过（8/8）
- 症状级验证（启动服务执行七类文件真实操作）：❌ 未执行（按你的要求已注明未做）

## 6. 交付总结与闭环结论
- **完成项**：A1–A9 均有代码/文档落地；核心目标链路打通。
- **受阻项**
  - Jest 命令与 `npm run build` 受当前环境只读文件系统限制，未形成完整前端构建/测试闭环。
  - 症状级验证未执行（7 类文件操作、拖拽移动、冲突场景、上传树反馈等需有服务运行环境）。
- **可发布性结论**：**暂不建议直接发布**，建议在可写文件系统环境补齐症状级验证后再定为可发。