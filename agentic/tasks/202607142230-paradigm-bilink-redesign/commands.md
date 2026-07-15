# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Read GOAL.md / CONTEXT.md（词条区段 sed/grep） | 读基石文档与范式相关 canonical 定义 | 成功 |
| 2 | grep 范式/paradigm 于 backend internal/pkg 与 frontend src | 盘点三套范式现状足迹 | 成功：diagramparadigm 域、document_templates、前端 diagramParadigms.ts 等 |
| 3 | cat internal/models/lexicon_term.go | 确认 lexicon 为词条字典结构 | 成功 |
| 4 | grep 架构范式/执行底座/评估镜头 于 docs、agentic | 确认架构范式 0 实现；引用 202606060044 审计 | 成功：审计明言「架构范式完全空白」 |
| 5 | Edit GOAL.md ×4 | 新增设计原则七、能力三补一等公民段、原则三补架构范式、六条→七条 | 成功 |
| 6 | Edit CONTEXT.md ×10+ | grill 决议逐条落词表：双链模型簇、Lexicon/Profile 边界、范式契约、落地形态、指导性参照 | 成功 |
| 7 | Skill grill-with-docs | 与用户逐题对齐范式重做设计 | 成功：十条决议 |
| 8 | date / ls docs/adr / git status / git log origin/main..main | 取任务时间戳、ADR 序号 0033、确认工作树仅 GOAL/CONTEXT 改动、无未推送提交 | 成功（首次误在 workspace 根执行 git 报 not a repo，改绝对路径后成功） |
| 9 | mkdir agentic/tasks/202607142230-paradigm-bilink-redesign | 立任务目录 | 成功 |
| 10 | Write 01/02/03/05/commands + docs/adr/0033 | 产出任务文档与 ADR | 成功 |
| 11 | git add（限定范围）+ commit + push | 提交设计定案（GOAL/CONTEXT/ADR/任务文档） | 成功：main c0710f0 |
| 12 | Skill prototype + artifact-design；Write ui-prototype.html；Artifact 发布 | UI/UX 先行：六屏走查原型（灵魂面板/双选用器各 3 结构变体），发布为私有 Artifact 供远程评审 | 成功：https://claude.ai/code/artifact/b824dbc8-8b92-4be5-82aa-f3cd729335b1 |
| 13 | 读 top-navbar.tsx / tailwind.config.js / globals.css / zh.json；重写 ui-prototype.html；Artifact 同址重发 | 用户否决 v1 通用壳；按正式前端复刻壳（TopNavbar/HF 亮色 token/Source Sans Pro/full-bleed/Cody 球） | 成功：main da105de |
| 14 | Edit 03-design §6.1/§6.3 + 05-delivery | 用户放行后回写变体裁决：灵魂面板=灵魂条、双选用器=Composer-first | 成功 |
| 15 | git worktree add + codex exec（gpt-5.6-sol ultra，后台）| S1 后端骨架（三表+AutoMigrate+/api/paradigms 域+authz 门注册+OpenAPI+测试+gate）派 codex 实施，Claude 验收 | 成功：本 worktree 完成 S1 后端闭环，`make gate` 全绿 |
| 16 | Read 03-design / CONTEXT 范式词表 / diagram_template / diagramparadigm / router / authz gate / migrate / OpenAPI / testing 规则 | S1 实施前完整确认定案、现行分层、迁移与门禁 | 成功；确认不运行 Docker，并补出 ledger 化 AutoMigrate 的升级库步骤 |
| 17 | `go test ./pkg/api -run '^TestAuthzRouteGate$' -count=1 -v` | 建立授权路由门基线 | 失败：默认 `/home/quboliu/.cache/go-build` 不可写 |
| 18 | `GOCACHE=/tmp/codex-go-build-cache go test ./pkg/api -run '^TestAuthzRouteGate$' -count=1 -v` | 使用可写缓存重跑授权路由门基线 | 成功：PASS，`ok .../pkg/api 0.086s` |
| 19 | `python3 -c "import yaml; yaml.safe_load(open('api/openapi.yaml', encoding='utf-8'))"` / `bash scripts/check-openapi-drift.sh` | 建立 OpenAPI YAML 与漂移门基线 | 成功：5 paths / floor 5 / registered 260 |
| 20 | `python3 -m openapi_spec_validator api/openapi.yaml` | 建立 OpenAPI 语义校验基线 | 失败：本机未安装 `openapi_spec_validator`；CI 会安装，本次以 YAML parse + gate 并在可用时重跑 |
| 21 | Collaboration 子任务（模型/迁移、paradigm 域、OpenAPI）+ `apply_patch` | 并行落三表、分层 API、测试与契约，主 agent 统一审查整合 | 成功；全部子任务未 commit、未运行 Docker |
| 22 | `GOCACHE=/tmp/code-scalpel-gocache go test ./internal/models ./internal/migrate` | 首轮验证模型与 0134 迁移 | 首轮部分失败：SQLite 不支持 PostgreSQL `DEFAULT gen_random_uuid()` 从零建表；改为预建 UUID 主键的存量表后验证幂等补列/索引 |
| 23 | `GOCACHE=/tmp/code-scalpel-gocache go test ./internal/models ./internal/migrate` | 重跑模型精确列/enum/索引与迁移测试 | 成功：两包 PASS |
| 24 | `GOCACHE=/tmp/code-scalpel-gocache go test ./pkg/api/paradigm -count=1 -v` | 验证 CRUD、过滤、版本、双链、owner 隔离、级联删除与输入边界 | 成功：6 组行为测试全部 PASS |
| 25 | `go vet ./pkg/api/paradigm ./internal/models ./internal/migrate ./pkg/api` / `golangci-lint run` | 定向静态检查 | 成功：PASS，0 issues |
| 26 | `go test -race ./pkg/api/paradigm ./internal/models ./internal/migrate -count=1` | 新切片竞态回归 | 成功：三包 PASS |
| 27 | `go test ./pkg/api -run '^TestAuthzRouteGate$' -count=1 -v` / `bash scripts/check-openapi-drift.sh` / 严格 YAML 唯一键+$ref 检查 / `git diff --check` | 验证 333 路由安全地板、OpenAPI 契约与差异卫生 | 成功：authz PASS；11 paths / floor 11 / registered 266；YAML 94 refs 有效；diff 无空白错误 |
| 28 | Write `rollback.sql` | 按 P 级要求提供三表顺序回滚与 0134 ledger 撤销脚本 | 成功：仅落脚本，未执行破坏性回滚 |
| 29 | `GOCACHE=/tmp/code-scalpel-gocache GOLANGCI_LINT_CACHE=/tmp/code-scalpel-golangci-cache make gate` | 执行提交前唯一后端本地质量门 | 成功：全绿；vet / lint 0 issues / 三二进制构建 / 全量单测均通过；总覆盖率 46.2% > floor 45% |
| 30 | `git add <模型/迁移文件> && git commit ...` | 执行第一批模型/迁移提交 | 失败：无法在 workspace 外的只读 Git worktree 元数据目录创建 `index.lock`；未产生暂存或提交 |
| 31 | `cat .git` / `git rev-parse --git-dir --show-toplevel` / `git status` / `git diff --cached --name-only` | 核对 commit 失败根因与工作树完整性 | 成功：Git dir 指向 `code-scalpel/.git/worktrees/code-scalpel-paradigm-s1`；暂存区为空，所有改动仍完整保留在工作树；未 push |
| 32 | OpenAPI 严格唯一键/$ref 解析 + `bash scripts/check-openapi-drift.sh` + `git diff --check` | 交付文档回填后的最终静态复核 | 成功：94 refs；11 paths / floor 11 / registered 266；差异无空白错误 |
| 16 | make gate（Claude 独立重跑）+ 三批 git commit + ff merge + push | S1 验收：不信 codex 自报亲验 gate；分批入库合 main | 成功：46.2%≥45%，main 6c7cfc7 |
| 17 | docker compose build/up server + docker logs | 部署 S1 到主栈，确认 0134 迁移落库 | 成功：applied 156ms，Server listening |
| 18 | bash s1-smoke.sh（边缘 :8000，临时账号） | 症状级冒烟 10 项全回路（CRUD/版本/双链/409/400/越权404/级联删） | 10/10 全过；首轮修正脚本侧 display_name 与 {items,total} 解析 |
