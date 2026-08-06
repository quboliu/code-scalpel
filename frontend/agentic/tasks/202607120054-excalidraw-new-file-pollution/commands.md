# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | psql（source 长度/md5/前缀/中段指纹/时间差） | 症状级取证：新建文件落库内容=postgresql 图变体，创建后 24~27s 被覆盖 | 铁证成立 |
| 2 | Read ExcalidrawBoard/excalidrawScene/StudioShell/CanvasPane/DrawioBoard/MarkdownEditor | 根因定位 + 全编辑器排查矩阵 | 双缺陷锁定，drawio/markdown/dsl 免疫 |
| 3 | git log/show 04f63f2 与 99c1967 | 起源考古：双缺陷自 07-01 v2 迁入即存在 | 确认非近期回归 |
| 4 | COVERAGE 登记 D-7 🐞 + d-pipeline.spec.ts 追加用例 | 先登记后修 | 成功 |
| 5 | npx playwright --grep D-7（修复前） | 红钉复现：B 落库含 A 的 D7-POLLUTION-MARKER 全部元素 | 预期红，复现成立 |
| 6 | Edit excalidrawScene.ts + StudioShell.tsx | 双根治（引擎层空场景语义 + 共享层切换清空不变量） | 成功 |
| 7 | vitest excalidrawScene.test.ts + npm run check | 单测 4/4，check 649/649 | 全绿 |
| 8 | docker compose build/up（FE）+ D 组+N 组全量 | 部署后回归 | 6/6 全绿，D-7 转绿 |
| 9 | npm run test:st:smoke | 冒烟门禁 | 4/4 绿 |
| 10 | psql 备份两污染文件 source → 任务目录 + UPDATE 置空 | 存量处置（可逆） | 备份 37KB×2，length=0 实证 |
