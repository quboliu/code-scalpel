# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 输出 `202606181002` |
| 2 | `sed -n '1,240p' .../WarningBanner.tsx` | 阅读 UA 原生 WarningBanner | 成功 |
| 3 | `sed -n '1,240p' .../CardsWarningBanner.tsx` | 阅读本地 CardsWarningBanner | 成功 |
| 4 | `rg -n "warning|Warning|issues|copy|fatal|expand" .../cards` | 搜索本地 warning 相关实现与 locale | 成功 |
