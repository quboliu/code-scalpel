# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | read handlers.go Handle / loader / collector / ir_converter | 评估 god-method 债 + 重构面 | 确认单轮+bolt-on，决定抽 composer |
| 2 | 新增 profile_compose.go（composer + sectionSpec + 并发 + 装配）| 重构生成内核 | 见 03 |
| 3 | Edit handlers.go：Handle 变薄 + meta.generation | 重构 | 编译 OK |
| 4 | 修正：架构图改确定性附图（不喂 LLM 复制）+ paradigm 注入每节 | 保切片1 保证 + 修范式回归 | OK |
| 5 | sed 删 dead code（buildProfilePrompt / injectArchitectureDiagram / const）+ gofmt | 不留屎山 | build OK，0 dead 引用 |
| 6 | 删 dead 测试 + 改 orchestrator 测试为分章节断言 | 测试跟进 | — |
| 7 | go test ./pkg/artifact/ -race | 并发安全验证 | 暴露 fake provider 竞态（7≠8）→ 加锁修复 → 通过 |
| 8 | docker compose build worker ×2（含代码块 instruction 收紧）| 部署 | exit 0 |
| 9 | up -d generation-worker + profile rerun（按 project+track 取最新 run）| 重生成 | 新 run succeeded |
| 10 | psql：generation/code_context/architecture meta | 结构化核验 | mode:sectioned, 8/8 produced, injected/retrieved true |
| 11 | psql：blob 表 / inline_data / object_etag | 定位 25KB 产物存储 | 超阈值走 S3，inline 空 |
| 12 | curl profile-card API 取全文 | 读 25KB 产物 | 成功 |
| 13 | grep：## 章节 / mermaid / go 块 / file:line / tmp | 症状级核验 | 8 节序对、图在架构节、6 go 块、13 file:line、0 泄漏 |

> 排查：① profile rerun 每次新 run id → 按 project+track 取最新；② 25KB 产物存 S3 blob（content_text/inline_data 空）→ 改用 API 读；③ 首版 0 代码块 → 收紧 instruction 后 6 块。neo4j 密码容器内自取。
