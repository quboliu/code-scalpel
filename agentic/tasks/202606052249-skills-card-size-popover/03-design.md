# 方案设计

task: 202606052249-skills-card-size-popover
最终方向：方案 C —— "卡片大小" popover（用户已选定）

## 候选方案对比

| 方案 | 描述 | 取舍 |
| --- | --- | --- |
| A 统一密度图标控件 | 模式+密度合一的 4 段图标控件 | 最极简，但抹掉模式/密度两轴语义 |
| B 主切换+密度步进 | 网格/列表 + 内联 glyph 步进 | 保留两轴，但密度仍夹在工具栏占位 |
| **C 卡片大小 popover** | 网格/列表 + 独立"卡片大小"按钮开 popover | 语义最清晰（大/中/小），多一次点击——用户选定 |

## 最终方案

### 控件结构

把 page.tsx:230-292 的三段胶囊拆成两个独立控件：

1. **模式胶囊**：`[ ▦ 网格 | ☰ 列表 ]`（去掉中间数字下拉，只剩两段）。
2. **卡片大小按钮**：独立 rounded-full 小胶囊 `[ ▦ 卡片大小 ▾ ]`，
   用 `DropdownMenu` 承载 popover。list 模式下禁用并降透明度（密度对单列列表无意义）。

### 卡片大小 → 列数语义映射

```
大  → 3 列（宽松）
中  → 4 列（适中）
小  → 5 列（紧凑）
```

新增常量：
```ts
const CARD_SIZE_OPTIONS: { columns: SkillGridColumns; label: string; hint: string }[] = [
    { columns: 3, label: '大', hint: '每行 3 个' },
    { columns: 4, label: '中', hint: '每行 4 个' },
    { columns: 5, label: '小', hint: '每行 5 个' },
]
```

### popover 内容

竖排三行，每行 = 密度缩略图 + 标签(大/中/小) + 提示(每行 N 个) + 选中态 Check。
缩略图随档位变化（N 个迷你竖条），active 行高亮 accent。
新增模块级小组件 `DensityThumb({ columns, active })`：在 w-10 h-7 圆角框内画 N 条迷你卡片。

### 交互

- 点模式段 → `setPreferredLayoutMode`。
- popover 选档 → `setPreferredGridColumns(columns)`（沿用，已会强制 grid 模式）。
- list 模式：卡片大小 trigger `disabled` + `opacity-50`，不可开。
- 触发器尾部显示当前档位标签（如"卡片大小 · 中"），所见即所得。

### 变更点

- page.tsx import：新增 `Grid2x2` 图标；保留 Check/ChevronDown/LayoutGrid/List。
- 新增 `CARD_SIZE_OPTIONS` 常量、`DensityThumb` 组件、`cardSizeLabel(columns)` 小工具。
- 替换 page.tsx:230-292 工具栏 JSX。

### 接口/数据结构变更

无。`layoutMode`/`gridColumns`/localStorage `{mode,columns}`/`getSkillGridClass` 全不变。

### 兼容性 / 回滚

- 纯前端展示层替换，无 API、无存储格式变更。
- 回滚 = revert 单文件 diff 即可。

### 验证方案

- `npm run build`（或 lint/tsc）确保类型通过。
- frontend-verify（puppeteer）：截图确认无 `N列` 下拉、网格/列表/大中小切换、
  list 模式按钮禁用、刷新复原。
