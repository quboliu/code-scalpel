# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Read BucketExplorer.tsx / useServerDiagramDraft.ts | 确认根因 | 成功，确认 router.push 同 pathname hash 变更不触发 hashchange |
| 2 | curl POST /api/v1/auth/login | 取 admin token（仅 shell，不落盘） | 成功 |
| 3 | puppeteer-core + /usr/bin/chromium 只读复现 | live 前端 192.168.67.3:3000 复现现状 Bug | 成功：直接点图 B 后 hash 停留 `#load-diagram=<B>` 未规范化为 `#diagram=`，证明 applyHash 未触发、图未加载 |
| 4 | Edit BucketExplorer.tsx | 实施 fix（openAsset 走 location.hash + useActiveAssetId 正则扩展） | 成功 |
| 5 | git checkout -b fix/draw-bucket-nav | 建 fix 分支 | 成功 |
