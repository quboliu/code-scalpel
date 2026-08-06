# 04 验证

## 1. 验证范围

本次验证覆盖以下改动文件：

- `web/app/src/app/(dashboard)/diagram-sets/[id]/page.tsx`
- `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
- `web/app/src/components/doc-collection/DocSideModules.tsx`
- `web/app/src/app/(dashboard)/analysis-templates/page.tsx`

## 2. 已执行验证

| 验证项 | 命令/方式 | 结果 |
| --- | --- | --- |
| 去金检查 | `rg "amber|yellow|gold|bg-amber|text-amber" ...` | 无命中 |
| 图详情核心能力保留 | `rg "api.diagramSets.createVersion|api.workspace.bindDiagramSet|GraphRenderer|ParamPanel|ParadigmBindingStatus|handleRestore" ...` | 均仍存在 |
| 文档详情核心能力保留 | `rg "api.documents.update|api.documents.runAutoTag|api.documents.runExtraction|MarkdownSourceEditor|MarkdownView|TagInput|DocSideModules|handleEditorSave|handleEditorChange" ...` | 均仍存在 |
| 旧路由重定向保留 | `rg "redirect\\('/skills'\\)|HF 视觉面" analysis-templates/page.tsx` | `redirect('/skills')` 保留 |
| diff 空白检查 | `git diff --check` | 通过，无输出 |
| 改动范围检查 | `git diff --name-only` | 仅目标页面、文档详情专用侧栏组件、任务文档 |

## 3. 未执行验证

- 未运行 `npm`、build、Docker，遵守用户硬约束。
- 未做浏览器截图/症状级验证；用户已说明 reviewer 会 build/screenshot。

## 4. 风险与观察点

- `PageHeader` 的 title 接收文档标题输入框，需 reviewer 在浏览器里确认长标题输入在移动端不溢出。
- `MarkdownSourceEditor`、`GraphRenderer` 未重写，理论上功能风险低；仍需 reviewer 通过真实页面验证保存、渲染、切换模式。
- `analysis-templates` 不是独立 UI，仍是 redirect-only；这是按现状和历史任务保持兼容的选择。

## 5. 结论

静态验证通过。未运行构建与截图验证，闭环状态为「代码与静态复查完成，等待 reviewer build/screenshot」。
