# 命令与工具记录

## 文档信息

- Task ID: 202605161045-graph-v2-user-guide
- 日期: 2026-05-16

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `ls docs/ + find docs -maxdepth 2 -type d` | 摸清 docs 结构选落盘位置 | ✅ 选 docs/ 根（与 cicd-devops-guide 同层） |
| 2 | `find src/app/(dashboard)/codesets/[id]` | 区分 codeset 各 page | ✅ |
| 3 | `grep -n labelZh\|labelEn\|href` `graph-module-nav.tsx` | 列出 graph 5 个 page tab | ✅ |
| 4 | 读 V2GraphPage shortcuts 数组 L448-519 | 完整快捷键清单 | ✅ |
| 5 | 读 ThemePicker.tsx | 主题枚举与默认值 | ✅ |
| 6 | Write docs/knowledge-graph-user-guide.md | 落盘说明书 | ✅ |
