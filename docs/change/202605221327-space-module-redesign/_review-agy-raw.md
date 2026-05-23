我已对当前工作目录 `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign` 下的所有后端 Go 代码、Next.js 前端组件、设计文档及其实施成果进行了全面、深入的批判性代码评审。

通过对代码的逐行静态分析，我发现了多处**高难度、高质量的卓越实现**，但也揪出了**数个导致功能完全瘫痪、严重偏离设计协议的【阻塞】级硬伤**。以下是具体的审查清单及结论。

---

## 评审成果报告

### 1. 后端文件管理（高风险，重点审）

#### 【落实情况】
*   **整棵子树系统文件保护**: **落实非常优秀**。
    *   在 [service.go:L359-368](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/service.go#L359-L368) (`DeleteItem`) 和 [service.go:L461-470](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/service.go#L461-L470) (`RenameItem`) 中，均调用了 `s.findSubtreeItemsByPath` 查出整棵子树，并通过 `s.ensureNoSystemItems` 校验子树中的每一个 item。
    *   [service.go:L625-L636](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/service.go#L625-L636) 中，`isSystemItem` 能够准确检验后代是否有 `ProfileRole != ""` 或 `ProfileGroupID != nil`。若任一后代包含系统保护属性，整体拒绝并抛出 `ErrSpaceProtectedItem`。
*   **目录级联更新与行锁一致性**: **逻辑极其卓越**。
    *   [service.go:L417-544](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/service.go#L417-L544) 完美实现了目录重命名/跨级移动。
    *   首先通过 `tx.Clauses(clause.Locking{Strength: "UPDATE"})` 加排他行锁（[service.go:L419](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/service.go#L419)），避免并发脏读。
    *   其次，将子树按 Path 长度由长到短排序（[service.go:L487](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/service.go#L487)），在第一个循环中安全地批量级联更新 `path`、`name`、`updated_by` 和 `updated_at`。
    *   最后，在第二个循环中通过预先构建的 `newPathToID` 高效转换并级联更新所有子节点的 `parent_id`（[service.go:L512-537](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/service.go#L512-L537)）。这解决了复杂嵌套树结构在改名和跨级移动时的脏结构问题。
*   **部分唯一索引迁移与幂等**: **完美落实**。
    *   [migrate_space_item_indexes.go:L12-43](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/internal/bootstrap/migrate_space_item_indexes.go#L12-L43) 中实现了 `MigrateSpaceItemPathIndex` 和 `RollbackSpaceItemPathIndex`，成功将旧的全局唯一索引切换为 `WHERE deleted_at IS NULL` 的部分唯一索引，允许软删除路径的同名文件重建。该迁移在 [cmd/server/main.go:L144](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/cmd/server/main.go#L144) 中幂等调用，逻辑严密，并提供了解耦的可回滚脚本。
*   **统一错误码**: **完美落实**。
    *   在 [handler.go:L363-405](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/handler.go#L363-L405) 中，业务错误均被映射为统一的错误码 `space_protected_item` / `space_conflict` / `space_target_exists` / `space_not_found` / `space_invalid_path`。

#### 【发现缺陷】
> [!IMPORTANT]
> **【建议】后端软删除残留 revision 数据孤岛**
> *   **证据**: [service.go:L370-375](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/service.go#L370-L375) (`DeleteItem`) 仅软删除了 `models.ProjectSpaceItem`，未对关联的 revisions 历史记录进行清理；同样，在 [service.go:L454-458](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/pkg/api/space/service.go#L454-L458) (`RenameItem` 的 `Overwrite` 覆盖模式删除) 中，也未对目标子树的 revisions 执行清理。
> *   **后果**: 导致 `project_space_revisions` 中遗留大量已删文件的历史版本（脏数据），虽然不影响前端业务渲染，但不符合设计文档中 “单事务内递归软删除子树所有 item 及其 revision” 的设计初衷。
> *   **修正方向**: 在 `DeleteItem` 和覆盖删除的 `tx` 中，同步软删除关联的 `project_space_revisions`（或在 GORM 模型上定义 `OnDelete:CASCADE` 级联软删除，若配置支持）。

---

### 2. 前端 Markdown Live Preview

#### 【落实情况】
*   **Plate 可靠序列化**: **落实优秀**。
    *   在 [markdown.ts:L17-57](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L17-L57) 中封装了全新的 Plate 插件配置，并使用 `@udecode/plate-markdown` 的 `deserializeMd` 和 `serializeMd` 完成了无损的双向转换（[markdown.ts:L74-98](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts#L74-L98)），彻底规避了有损的 `valueToPlainText`。

#### 【发现缺陷】
> [!CAUTION]
> **【阻塞】严重违背评审意见：完全缺失 Markdown 往返 Golden Test**
> *   **证据**: 尽管在 `web/app/src/__tests__/` 下建立了 [space](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/__tests__/space) 目录，但该目录**完全为空**，未落实任何测试文件。
> *   **后果**: 无法对 Markdown 往返序列化的保真度设置准入门槛。若无法证明关键语义（粗体、表格、wikilink 等）不丢，按照 `03-design.md:L172-173` 设计约束，Live Preview 应当做降级处理。
> *   **修正方向**: 在 [web/app/src/__tests__/space](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/__tests__/space) 下补全 markdown-roundtrip-golden.test.ts 单元测试。

---

### 3. 前端 Diagram 复用

#### 【落实情况】
*   **只读引用与模块零污染**: **落实完美**。
    *   在 [DiagramEditor.tsx:L5-9](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/DiagramEditor.tsx#L5-L9) 中，以只读方式引入了原 `draw` 模块的画布、编辑器面板及适配器。
    *   经 `git status` 核实，除 space 新增代码外，原 `draw` 模块本体在此分支上**完全未被修改**，彻底符合复用原则。
*   **Remount 隔离**: **完美落实**。
    *   在 [DiagramEditor.tsx:L119, L136](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/DiagramEditor.tsx#L119) 中，均通过 `key={itemId}` 绑定，在切换 Space 文件时强行 remount 组件，解决了 iframe/Canvas 缓存残留问题。
*   **空内容注入与解析降级**: **落实优秀**。
    *   在 [diagram-adapter.ts:L36-39](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/diagram-adapter.ts#L36-L39) 中，`sanitizeSource` 会在内容为空时自动注入对应引擎的 `defaultSource`。
    *   在 [DiagramEditor.tsx:L127, L144](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/DiagramEditor.tsx#L127) 中，针对格式错误的 drawio XML 或 excalidraw JSON 会安全降级渲染 `SpaceErrorState`，并引导用户去 `Source` 源码模式修复，体验良好。

---

### 4. SVG XSS 预防

#### 【落实情况】
*   **SVG 隔离净化**: **落实良好**。
    *   在 [ImageViewer.tsx:L15-20](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/ImageViewer.tsx#L15-L20) 中，引入了 `DOMPurify` 针对 SVG profile 进行了严格净化，杜绝了 script 和事件属性注入 XSS。

#### 【发现缺陷】
> [!WARNING]
> **【建议】SVG 渲染未做水合隔离，极易引发 Hydration Mismatch 警告**
> *   **证据**: [ImageViewer.tsx:L16](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/ImageViewer.tsx#L16) 中，利用 `typeof window === 'undefined'` 作为 SSR 时退回空串的依据。
> *   **后果**: Next.js 在服务端初次渲染的 HTML 结构中，`dangerouslySetInnerHTML` 的值是 `""`；而客户端水合后，由于 `window` 可用，它会立刻替换为净化后的 SVG 内容，从而在浏览器控制台**必定引发 Hydration Mismatch 警告**。
> *   **修正方向**: 引入 `isMounted` 状态，确保在组件 `useEffect` 挂载完毕后才进行客户端特有的 SVG 渲染，或通过 Next.js 的 `dynamic(() => ..., { ssr: false })` 动态加载。

---

### 5. CSV 双模式

#### 【落实情况】
*   **统一 serde 与双向同步**: **落实完美**。
    *   在 [csv.ts:L8-96](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_lib/csv.ts#L8-L96) 中，实现了一套精密的 CSV 流式编解码算法，支持 CRLF 规范化、双引号包裹与转义。
    *   在 [CsvEditor.tsx:L33-45](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/CsvEditor.tsx#L33-L45) 中，`rows` 和 `draft` 通过 `useMemo` 与 `syncDraft` 构成了完美的双向同步环路，表格单元格编辑后能立刻安全写回 `draft`。

---

### 6. 设计偏离 / 遗漏 与 前端致命性漏洞

#### 【发现缺陷】
> [!CAUTION]
> **【阻塞】致命硬伤：前端未绑定任何文件保存与自动保存机制！**
> *   **证据**: 通过对整个 space 模块目录的检索，虽然 [use-space-file.ts:L51-73](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts#L51-L73) 提供了 `save` 和 `saveWithoutEmptyGuard` 触发 API，但在前端所有组件（[SpaceShell.tsx](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx)、[SpaceToolbar.tsx](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceToolbar.tsx)、以及各类型编辑器）中，**完全没有看到任何地方调用了 save 动作**！
> *   **后果**:
>     1. 工具栏只渲染了“未保存”/“已保存”状态（`SpaceToolbar.tsx` 中 `SaveStatus` 接收 `dirty` 状态并正确展示黄色圆点），但**完全没有保存按钮**。
>     2. 代码中没有任何自动保存（`autosave`）的定时器或防抖监听。
>     3. 代码中没有任何对键盘 `Ctrl+S` / `Cmd+S` 的监听。
>     *   这导致**整个 Space 编辑器只能阅读、只能在内存草稿中编辑，用户却没有任何办法将改动保存入库**！这直接导致整个功能处于**完全瘫痪**状态。
> *   **修正方向**:
>     1. 在 [SpaceToolbar.tsx](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceToolbar.tsx) 加上手动“保存”按钮。
>     2. 在 [use-space-file.ts](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts) 或 [SpaceShell.tsx](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx) 加上 `Ctrl+S` / `Cmd+S` 键盘事件绑定，并提供 debounce 的 `autosave` 机制。

> [!CAUTION]
> **【阻塞】遗漏核心交付：完全缺失 04-verification.md 验证文档**
> *   **证据**: 经物理扫描 [docs/change/202605221327-space-module-redesign/](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign/docs/change/202605221327-space-module-redesign) 目录，没有产出任何名为 `04-verification.md` 的文档。
> *   **后果**: 与设计文档第 11 章的要求冲突，缺少了对测试步骤和症状级真实测试的记录。
> *   **修正方向**: 新建并编写 `04-verification.md`，如实陈述测试用例与验证结果。

---

## 总体结论

### **不建议合入 (不可合入)**

**理由**:
虽然此分支在**后端逻辑、级联删除与级联重命名、乐观锁、数据库唯一索引部分迁移**等复杂底层操作上展现出了**极其高超、优雅的设计与代码规范**，但前端部分在最终合并交付时却留下了**致命空洞**：
1. **保存与自动保存机制完全漏掉绑定**：用户所有的编辑修改在前端如同“单机草稿”，无法保存入库，Space 编辑核心链路完全断档瘫痪。
2. **黄金测试 (Golden Test) 完全为 0**：没能为 Plate 编辑器的 markdown 解析与序列化提供可靠的准入保障。
3. **验证文档遗漏**。

该分支暂时**不可合入**，必须在修复前端保存绑定 Bug、补全前端 Markdown 往返测试、补产出验证文档后，方能批准合入。
