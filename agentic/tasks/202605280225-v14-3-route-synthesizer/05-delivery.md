# 05 交付总结 — v1.4 #3 Framework-aware route synthesizer

本任务按 brief 的 Phase 1 完成 Python FastAPI route synthesis。已先用本地
`pysrc2cpg` 和 Joern 对真实 FastAPI fixture dump CPG，确认 decorator 被表示为
route `CALL` + decorator wrapper `CALL` + `METHOD_REF` 指向 handler；随后只修改
`agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`，新增 FastAPI
`@app.*` / `@router.*` route 识别，把 File 到 handler 的 `REFERENCES` 边写入 IR，
并带 `route_method`、`route_path`、`cpg_inferred=fastapi.route` properties。为防止
同一 handler 多 route 被吞掉，也调整了 route edge dedup key。

验证已使用真实 FastAPI fixture、真实 `/tmp/fa-route-synth/fa-cpg.bin`、真实
`/tmp/fa-route-synth/fa-ir.bin` 完成：Go `proto.Unmarshal` dump 出 5 条
`route_path -> handler` 边，分别为 `GET / -> root`、`GET /items/{item_id} -> read_item`、
`PUT /items/{item_id} -> update_item`、`GET /users/ -> read_users`、
`POST /users/ -> create_user`。本任务未运行任何 Docker / Docker Compose 命令，未做
Git commit；Docker 镜像重建与部署级验证按 brief 留给 Claude 在主仓库执行。闭环结论：
Phase 1 本地实现与真实 CPG/IR 验证已完成。
