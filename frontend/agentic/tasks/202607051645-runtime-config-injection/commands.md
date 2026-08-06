# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `grep process.env.NEXT_PUBLIC src/ next.config.js Dockerfile*` | 消费面全量盘点（发现登录页源码硬编码口令 fallback） | 成功 |
| 2 | P 级三件套落盘 + worktree | 设计先行 | 成功 |
| 3 | `codex exec`（五切片实施） | 派发实施，自验 lint/typecheck/test/build + grep 清零 | 成功，诚实上报 Dockerfile.cached 越范围残留 |
| 4 | Claude review：`python3` patch F1（CS_API_URL 浏览器视角 bug）+ Write F2（Dockerfile.cached 对齐） | 组长逐行审查修正 | 成功 |
| 5 | `docker build -t cs-frontend-a4-test .` | node 22 真实构建 | 成功 |
| 6 | `docker run --rm ×2`（env-one/env-two）+ curl config/缓存头/登录页 | 同镜像双环境症状级证明 | config 随 env 变、no-store、口令零命中 |
| 7 | `git commit/merge/push` + compose 重建部署 + 冒烟 | 合入部署 | 见 05 |
