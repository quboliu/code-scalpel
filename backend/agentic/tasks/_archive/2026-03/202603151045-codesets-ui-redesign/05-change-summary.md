# 修改说明

## 改了什么

1. 页面标题从"项目"改为"Codesets"
2. /codesets 页面整体 UI 重构为 HuggingFace Spaces 风格

## 改动文件

| 文件 | 变更 |
|------|------|
| `web/app/src/app/(dashboard)/codesets/page.tsx` | 重构页面布局和样式 |
| `web/app/src/lib/i18n.tsx` | 修改相关中文文本 |

## 具体改动

### 布局重构
- **头部**：标题 + 副标题改为同行布局，更紧凑
- **统计区**：4 个独立 Card → 行内紧凑统计标签，用 · 分隔
- **搜索栏**：方形 → pill 形圆角，柔和背景色
- **卡片**：添加轻阴影 + hover 上浮效果 + 内部分割线 + title hover 变色

### 文本改动
- `projects.title`：项目 → Codesets
- `projects.stats.total`：项目总数 → 总数
- `projects.stats.languages`：语言数 → 语言
- `projects.searchPlaceholder`：按项目名... → 按名称...
- 多处"项目"→ "Codeset"

## 配置/接口变更

无。

## 回滚预案

还原两个文件即可。
