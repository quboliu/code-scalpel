# commands — worktree root 卷纪律落盘

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree remove --force fix/doc-generation-chatty-output` | 删废弃 worktree（事故触发点） | 失败：Permission denied（`deployments/.data` root 拥有） |
| 2 | `find <dir> ! -user $(id -un)` | 定位 root 残留文件 | 命中 `deployments/.data` + `.data/server-memories` 2 项 |
| 3 | `sudo -n true` | 试无密码 sudo | 不可用，需用户手动 sudo |
| 4 | Read AGENTS.md / docker.md / iron-rules.md | 取编辑锚点 + 确认分层约定 | 完成 |
| 5 | Edit ×4（AGENTS.md ×2 / docker.md ×1 / iron-rules.md ×1） | 落实纪律 | 完成 |
