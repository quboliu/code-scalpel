# 02 现状分析

## 封面色条来源

`coverGradient(seed)` 定义在 `web/app/src/lib/tag-color.ts:83`：FNV-1a hash → 10 档 H（间距 36°）→ 取相邻两档 H 组双色 `linear-gradient`，角度也从 hash 取一档。同一 seed 永远同色（稳定不跳）。该基础设施由 task 202605240439 引入。

引用点（`grep coverGradient`）：

| 文件 | 行 | 卡片 | 是否本任务范围 |
| --- | --- | --- | --- |
| `app/(dashboard)/doc-collections/page.tsx` | 59(import) / 720(用) | DocCard（文章卡） | ✅ 是 |
| `components/doc-collection/ParadigmWorkspace.tsx` | 41(import) / 172(用) | ParadigmGalleryCard（模板卡） | ✅ 是 |
| `components/diagram-paradigm/DiagramParadigmWorkspace.tsx` | 42 / 241 | Diagrams 页范式卡 | ❌ 否（另一页，follow-up） |
| `__tests__/doc-collections/tag-color.test.ts` | — | 单测 coverGradient | 保留（函数不删） |

## DocCard 现状（page.tsx:690-907）

- L744-754：Hero 区 —— `<div h-[88px]>` 内联 `background: linear-gradient(...)`，居中一个 40px emoji。emoji = `doc.icon || firstEmoji(doc.title) || doc.title.charAt(0) || '📄'`（L721）。
- L756 起：Body —— 标题（line-clamp-2）、framework·摘要、tags、`DocumentParadigmControl`、metadata 页脚（日期/字数/模块数）。
- L818-835：hover ≥500ms 弹 markdown 前 600 字预览（Tooltip）。
- L837-845：置顶时左上 `left-2 top-2` 悬浮 amber 圆形 Pin 徽标（坐在色条上）。
- L846-904：右上 `right-2 top-2` 悬浮 DropdownMenu（打开/发布/置顶/归档/删除）。

## ParadigmGalleryCard 现状（ParadigmWorkspace.tsx:165-213）

- L186-191：同款 88px 渐变 Hero，居中白色 `Layers3` 图标（`text-white drop-shadow`）。注意：图标用 white，依赖色条作背景；去色条后必须改成中性色，否则白图标在白卡上不可见。
- L192-209：body 标题 + visibility Badge、摘要、版本/绑定数页脚。button 外层 `min-h-[236px]`。

## 关键依赖与注意

- 列表视图 DocListItem 不用 coverGradient（已 grep 确认），无需改。
- 去色条后：DocCard 的 Pin 悬浮徽标失去色条载体，需重新安置（拟移到图标块角标）；ParadigmGalleryCard 的 white `Layers3` 必须换中性色。
- `coverGradient` 函数本身保留（Diagrams 页 + 单测仍用），仅移除本页两处引用与 import。
