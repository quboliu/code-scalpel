# commands

task: 202606022100-bucket-explorer-collapse

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `grep My Bucket / explorer.title` | 确认 My Bucket = Workbench 左 Explorer | 现状 6px 把手不持久 |
| 2 | 改 layout.tsx + BucketExplorer.tsx | 窄轨折叠 + localStorage + 头部收起按钮 | 2 文件 |
| 3 | `tsc --noEmit` | 类型校验 | 0 error |
| 4 | `docker compose build frontend`（后台） | 构建 | Built |
| 5 | `up -d --no-deps frontend` | recreate | Started |
| 6 | `node verify_bucket_collapse.cjs` | puppeteer 折叠验证 | 260→44→刷新保持→展开 260，0 error |
