# 03 方案设计

## 候选方案对比

| 方案 | 描述 | 取舍 |
| --- | --- | --- |
| A 图标内联（采用） | 删 88px 色条，emoji/图标收进左上中性圆角小图标块，与标题同排；纯白内容卡 | 最统一、最高级，对标 Notion/Linear/Things，契合 HF 商业审美方向 |
| B 统一中性封面条 | 保留 88px 条但全卡同一中性微纹理底 | 仍有横条占高，质感提升有限 |
| C 单色品牌微调 | 色条收敛到单一品牌色系仅明度微差 | 仍保留色条，离「去掉」诉求最远 |

用户已选 **方案 A**。

## 最终方案

### DocCard（page.tsx）

- 删除 L744-754 的 88px 渐变 Hero `<div>`。
- Body 顶部新增「图标块 + 标题」同排行：
  - 图标块：`relative` `h-10 w-10` `rounded-lg` `border border-border/50` `bg-muted/40`，居中渲染 emoji（`text-[20px]`）。中性、无 hash 色。
  - 标题：紧随其后 `line-clamp-2`，行容器加 `pr-7` 给右上菜单按钮让位，避免重叠。
- 摘要段落改为整行（图标行下方全宽），与用户确认的预览一致。
- 删除 `grad` useMemo（L720）与 import 里的 `coverGradient`（L59）。
- **置顶指示重置**：去掉 article 级 `left-2 top-2` 悬浮 amber 圆徽标，改为「图标块左上角小角标」——在图标块（`relative`）内 `absolute -left-1 -top-1` 渲染 `h-4 w-4` amber 圆 + 2.5 号 Pin 图标。功能等价（一眼分辨置顶），且不与标题/菜单冲突。
- 右上 DropdownMenu、hover markdown 预览、tags、范式控制、metadata 页脚均不动。

### ParadigmGalleryCard（ParadigmWorkspace.tsx）

- 删除 L186-191 渐变 Hero。
- body 顶部新增同款中性图标块（`h-10 w-10` rounded-lg border bg-muted/40），内放 `Layers3 h-5 w-5 text-muted-foreground`（**关键**：从 text-white 改中性色，否则白图标在白卡不可见）。图标块与「标题 + visibility Badge」同排。
- 删 `grad` useMemo（L172）与 import `coverGradient`（L41）。
- button 外层 `min-h-[236px]` → `min-h-[180px]`（去掉 88px 条后避免卡过空）；`h-full` 仍保证同行等高。

## 变更点清单

1. `page.tsx`：import 去 coverGradient；删 grad；DocCard Hero→图标内联；Pin 徽标→图标块角标。
2. `ParadigmWorkspace.tsx`：import 去 coverGradient；删 grad；Hero→图标内联（Layers3 改中性色）；min-h 调整。

## 接口/数据结构变更

无。纯展示层。`coverGradient` 函数与单测保留不动。

## 兼容性 / 回滚

- 兼容性：不动数据与 API；列表视图、Diagrams 页不受影响。
- 回滚：`git revert` 本次 commit 即恢复色条。

## 验证方案

1. `npm run lint` + `tsc`/`next build` 编译通过（确认无未用 import 报错）。
2. 既有 `tag-color.test.ts` 仍绿（coverGradient 未动）。
3. frontend-verify 截图 live `/doc-collections` 文章 + 模板两视图：无彩虹、图标块内联、置顶可分辨、console error=0。
4. 量右上菜单按钮与标题不重叠（DOM 几何或目视）。
