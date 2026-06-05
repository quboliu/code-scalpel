# commands —— 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Read 用户截图 PixPin_2026-06-05_14-52-11.png | 看「风格不统一」标注 | codeset 卡空洞 vs doc 卡丰富 |
| 2 | frontend-verify shot /doc-collections | 改前 live 现状 | 确认密度不一致 |
| 3 | ui-ux search domain ux | 一致性/密度参考 | 无输出（容错） |
| 4 | AskUserQuestion ×2 | 卡片一致性 + 布局方向 | 统一紧凑卡 + 套用 codesets 布局 |
| 5 | Edit ×多 | state/feed sort、工具条瘦身、facet 边栏、统一卡骨架、FacetGroup/Item/Chip | 成功 |
| 6 | `npx tsc --noEmit` | 类型检查 | exit 0 |
| 7 | `docker compose build frontend` | 重建（next build 门禁） | Built exit 0 |
| 8 | `docker compose up -d frontend` | 重启前端 | Started |
| 9 | frontend-verify 量 article 高度 + facet/list 截图 | 症状级验收 | 高度方差 10px；facet/排序/list 正常；error=0 |
