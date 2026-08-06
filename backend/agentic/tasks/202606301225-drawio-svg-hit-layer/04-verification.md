# 验证记录

已执行：

- `cd code-scalpel-v2 && npx tsc --noEmit`：通过。
- `cd code-scalpel-v2 && npx vitest run`：3 个测试文件、3 个测试通过，覆盖 `sanitizeSvg`、`drawioCells`、`drawioHitTest`。
- `cd code-scalpel && go build ./...`：通过。
- `cd code-scalpel && go test ./pkg/api/drawchat/...`：通过。
- `drawio --no-sandbox -x -f svg ...`：无 X server 失败；改用 `xvfb-run -a drawio --no-sandbox -x -f svg ...` 成功生成真实 drawio SVG fixture，fixture 含 `data-cell-id="opt|pln|exe|e-opt-pln|e-pln-exe"`。
- `docker compose -f deployments/docker-compose.yml up -d --build server`：server 镜像重建并启动，后端 `/health` 返回 200。
- `cd code-scalpel-v2 && docker compose up -d --build frontend-v2`：首次因 Docker 内 npm 10 与 lock 不同步失败；用 Docker Node 20/npm 10 执行 `npm install --package-lock-only` 同步 lock 后重试成功，frontend-v2 容器在 `:4000` 启动。
- `curl POST :8080/api/v1/draw-agent/chat`，带 `targets:[{cell_id:"opt",cell_kind:"vertex",confidence:0.9}]`：DB `agent_sessions.input.query` 含 `命中节点（权威）`、`cell_id=\`opt\` label=\`Optimizer\` [vertex]`，不含旧节点清单/九宫格百分比。
- `curl POST :8080/api/v1/draw-agent/chat`，targets 为空：DB `agent_sessions.input.query` 含 fail-loud 文案和 `当前编辑器源码：已省略`，不含旧节点清单、`mxCell id="opt"` 源码或九宫格方向。
