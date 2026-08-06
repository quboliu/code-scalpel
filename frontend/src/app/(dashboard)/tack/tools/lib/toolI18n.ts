// 工具目录人话双语文案（task 202607050155 追加轮）。
// 后端 tool description 是给 Agent 看的契约原文（中英混排、含指令语气），
// 不适合直接摆进人看的目录页；此表提供面向人的中英描述与参数说明，
// 查不到的条目回退到后端原文。新工具上线 = 追加一条 TOOL_I18N。
export interface BiText {
    zh: string
    en: string
}

export interface ToolI18nEntry {
    desc: BiText
    params?: Record<string, BiText>
}

// 跨工具复用的参数文案（工具级条目未覆盖时兜底）。
const COMMON_PARAMS: Record<string, BiText> = {
    project_id: { zh: '项目（代码集）ID', en: 'Project (codeset) UUID' },
    routine_id: { zh: '例程 ID（来自 list_routines）', en: 'Routine ID (from list_routines)' },
    source_job_id: { zh: '来源分析 Job ID', en: 'Source analysis job UUID' },
    max_depth: { zh: '最大递归深度', en: 'Max recursion depth' },
    limit: { zh: '最大返回数量', en: 'Max results' },
}

export const TOOL_I18N: Record<string, ToolI18nEntry> = {
    // ── 文件 ──────────────────────────────────────────────────────────────
    list_files: {
        desc: { zh: '列出项目源码树中的文件与目录，支持目录过滤和 glob 模式。', en: 'List files and directories in the project source tree, with directory and glob filters.' },
        params: {
            dir: { zh: '仅列出该目录路径下的文件', en: 'Filter to files under this directory' },
            pattern: { zh: "glob 过滤模式（如 '*.go'、'**/*_test.go'）", en: "Glob pattern filter (e.g. '*.go', '**/*_test.go')" },
            limit: { zh: '最大返回文件数（默认 200）', en: 'Max files to return (default 200)' },
        },
    },
    search_in_files: {
        desc: { zh: '在全部项目源码文件中做正则搜索，返回匹配行及文件路径、行号。', en: 'Regex search across all project source files; returns matching lines with file path and line number.' },
        params: {
            pattern: { zh: '要搜索的正则表达式', en: 'Regex pattern to search for' },
            file_glob: { zh: "仅搜索匹配该 glob 的文件（如 '*.go'）", en: "Only search files matching this glob (e.g. '*.go')" },
            limit: { zh: '最大结果数（默认 50）', en: 'Max results (default 50)' },
        },
    },
    get_file_metadata: {
        desc: { zh: '获取源文件元数据：大小、行数、扩展名。', en: 'Source-file metadata: size, line count, extension.' },
        params: { file: { zh: '源文件路径', en: 'Source file path' } },
    },
    diff_files: {
        desc: { zh: '对比两个源文件，返回统一格式 diff。', en: 'Compare two source files and return a unified diff.' },
        params: {
            file_a: { zh: '第一个文件路径', en: 'First file path' },
            file_b: { zh: '第二个文件路径', en: 'Second file path' },
        },
    },
    get_source_code: {
        desc: { zh: '读取源文件代码内容，可指定行号范围，用于查看函数实际实现。', en: 'Read source-file content, optionally by line range — inspect real implementations.' },
        params: {
            file: { zh: '源文件相对路径', en: 'Source file path (relative)' },
            start_line: { zh: '起始行号', en: 'Start line' },
            end_line: { zh: '结束行号', en: 'End line' },
        },
    },
    // ── 图谱 ──────────────────────────────────────────────────────────────
    graph_statistics: {
        desc: { zh: '知识图谱统计：按类型的节点/边数量、图密度、平均度数。', en: 'Knowledge-graph statistics: node/edge counts by type, density, average degree.' },
    },
    find_all_paths: {
        desc: { zh: '查找两个代码实体之间的全部调用路径（不止最短路），适合完整影响面分析。', en: 'All call paths between two code entities (not just the shortest) — for complete impact analysis.' },
        params: {
            from_id: { zh: '起点实体 ID 或限定名', en: 'Source entity ID or qualified name' },
            to_id: { zh: '终点实体 ID 或限定名', en: 'Target entity ID or qualified name' },
            max_depth: { zh: '最大路径长度（默认 6）', en: 'Max path length (default 6)' },
            limit: { zh: '最多返回路径数（默认 10）', en: 'Max paths to return (default 10)' },
        },
    },
    list_packages: {
        desc: { zh: '获取项目全部包列表，含文件数、类型数、函数数统计。', en: 'List all packages with file/type/function counts.' },
        params: { filter: { zh: '包名关键词过滤', en: 'Keyword filter on package name' } },
    },
    list_package_contents: {
        desc: { zh: '列出指定包内所有声明（函数、结构体、接口等），可按类型过滤。', en: 'All declarations in a package (functions, structs, interfaces…), filterable by kind.' },
        params: {
            package: { zh: '包路径', en: 'Package path' },
            kind: { zh: '类型过滤：Function / Struct / Interface / Method', en: 'Kind filter: Function / Struct / Interface / Method' },
        },
    },
    get_entity_detail: {
        desc: { zh: '代码实体完整详情：方法列表、字段、实现的接口、调用关系。', en: 'Full entity detail: methods, fields, implemented interfaces, call relations.' },
        params: { entity_id: { zh: '实体 ID 或限定名', en: 'Entity ID or qualified name' } },
    },
    get_file_declarations: {
        desc: { zh: '获取指定源文件中定义的全部代码实体。', en: 'All code entities declared in a source file.' },
        params: { file: { zh: '源文件相对路径', en: 'Source file path (relative)' } },
    },
    get_transitive_deps: {
        desc: { zh: '获取指定包的传递依赖：直接与间接导入的全部包。', en: 'Transitive dependencies of a package: everything it imports directly or indirectly.' },
        params: {
            package: { zh: '包路径', en: 'Package path' },
            max_depth: { zh: '最大深度（默认 5）', en: 'Max depth (default 5)' },
        },
    },
    detect_circular_deps: {
        desc: { zh: '检测项目中所有包级循环依赖路径。', en: 'Detect all package-level circular dependency paths.' },
    },
    get_callers: {
        desc: { zh: '查找调用指定函数/方法的所有上游调用者，支持多层递归。', en: 'All upstream callers of a function/method, with multi-level recursion.' },
        params: {
            function_id: { zh: '函数实体 ID 或限定名', en: 'Function entity ID or qualified name' },
            max_depth: { zh: '最大深度（默认 3）', en: 'Max depth (default 3)' },
        },
    },
    get_callees: {
        desc: { zh: '查找指定函数/方法调用的所有下游被调函数，支持多层递归。', en: 'All downstream callees of a function/method, with multi-level recursion.' },
        params: {
            function_id: { zh: '函数实体 ID 或限定名', en: 'Function entity ID or qualified name' },
            max_depth: { zh: '最大深度（默认 3）', en: 'Max depth (default 3)' },
        },
    },
    get_call_path: {
        desc: { zh: '查找两个函数之间的最短调用路径。', en: 'Shortest call path between two functions.' },
        params: {
            from_id: { zh: '起始函数 ID', en: 'Source function ID' },
            to_id: { zh: '目标函数 ID', en: 'Target function ID' },
            max_depth: { zh: '最大深度（默认 10）', en: 'Max depth (default 10)' },
        },
    },
    get_call_hotspots: {
        desc: { zh: '被调用次数最多的函数/方法（调用热点），识别核心入口与关键依赖。', en: 'Most-called functions/methods (hotspots) — core entry points and critical dependencies.' },
        params: { limit: { zh: '返回数量（默认 20）', en: 'Result count (default 20)' } },
    },
    analyze_impact: {
        desc: { zh: '分析修改某实体的影响范围：直接/间接调用者、接口实现者、字段读写者。', en: 'Blast-radius analysis: direct/indirect callers, interface implementers, field readers/writers.' },
        params: {
            entity_id: { zh: '要分析的实体 ID', en: 'Entity ID to analyze' },
            max_depth: { zh: '最大深度（默认 3）', en: 'Max depth (default 3)' },
        },
    },
    get_implementations: {
        desc: { zh: '查找实现指定接口的所有类型。', en: 'All types implementing an interface.' },
        params: { interface_id: { zh: '接口实体 ID', en: 'Interface entity ID' } },
    },
    get_interfaces_of: {
        desc: { zh: '查找指定类型实现的所有接口。', en: 'All interfaces a type implements.' },
        params: { type_id: { zh: '类型实体 ID', en: 'Type entity ID' } },
    },
    get_field_access: {
        desc: { zh: '查询指定结构体字段被哪些函数读取或写入。', en: 'Which functions read or write a struct field.' },
        params: { field_id: { zh: '字段实体 ID', en: 'Field entity ID' } },
    },
    detect_write_conflicts: {
        desc: { zh: '检测被多个函数同时写入的字段（潜在并发冲突风险点）。', en: 'Fields written by multiple functions (potential concurrency conflicts).' },
    },
    get_complexity_report: {
        desc: { zh: '圈复杂度最高的函数排名，识别需要重构的复杂函数。', en: 'Functions ranked by cyclomatic complexity — refactoring candidates.' },
        params: {
            min_complexity: { zh: '最低复杂度阈值（默认 5）', en: 'Minimum complexity threshold (default 5)' },
            limit: { zh: '返回数量（默认 50）', en: 'Result count (default 50)' },
        },
    },
    detect_dead_code: {
        desc: { zh: '检测未被任何函数调用的导出函数（潜在死代码）。', en: 'Exported functions never called (potential dead code).' },
        params: { exclude_patterns: { zh: '排除的名称模式列表', en: 'Name patterns to exclude' } },
    },
    get_coupling_report: {
        desc: { zh: '包级耦合度报告：传入/传出耦合与不稳定性指标。', en: 'Package-level coupling report: afferent/efferent coupling and instability.' },
    },
    get_goroutine_launches: {
        desc: { zh: '项目中所有 goroutine 启动点（go 语句）的位置与所在函数。', en: 'All goroutine launch sites (go statements) with locations and enclosing functions.' },
    },
    search_entities: {
        desc: { zh: '按名字关键词模糊搜索代码实体（函数、结构体、接口等），用于拿到实体 ID。', en: 'Fuzzy-search code entities by name — the way to obtain entity IDs.' },
        params: {
            keyword: { zh: '搜索关键词', en: 'Search keyword' },
            kind: { zh: '实体类型过滤：Function / Struct / Interface / Method / Package', en: 'Kind filter: Function / Struct / Interface / Method / Package' },
            limit: { zh: '返回数量（默认 20）', en: 'Result count (default 20)' },
        },
    },
    execute_cypher: {
        desc: { zh: '执行自定义只读 Cypher 查询（预定义工具不够用时）；$projectId 指向当前项目，禁止写操作。', en: 'Custom read-only Cypher when predefined tools fall short; $projectId references the current project; writes forbidden.' },
        params: {
            cypher: { zh: 'Cypher 查询语句（只读）', en: 'Cypher query (read-only)' },
            max_rows: { zh: '最大返回行数（默认 50，上限 200）', en: 'Max rows (default 50, cap 200)' },
        },
    },
    // ── 生成 ──────────────────────────────────────────────────────────────
    load_graph_insights: {
        desc: { zh: '加载项目图谱洞察快照：热点包/文件/函数、跨包调用、循环依赖。', en: 'Graph insight snapshot: hot packages/files/functions, cross-package calls, cyclic deps.' },
    },
    retrieve_evidence: {
        desc: { zh: '基于图谱洞察热点，从项目归档中提取源码证据片段。', en: 'Pull source-code evidence snippets from the project archive, driven by insight hotspots.' },
        params: { max_files: { zh: '最多提取文件数（默认 4）', en: 'Max files to extract (default 4)' } },
    },
    generate_with_template: {
        desc: { zh: '用模板加上已收集的证据/洞察，经 LLM 或确定性渲染生成文档/图表产物。', en: 'Generate a document/diagram artifact from a template plus gathered evidence, via LLM or deterministic rendering.' },
        params: {
            diagram_set_id: { zh: '图集 ID', en: 'Diagram set UUID' },
            diagram_set_version_id: { zh: '图集版本 ID', en: 'Diagram set version UUID' },
            reference_document_ids: { zh: '参考文档 ID（逗号分隔，0–5 个）', en: 'Comma-separated reference document UUIDs (0–5)' },
            goal: { zh: '生成目标 / 提示词', en: 'Generation goal / prompt' },
            output_language: { zh: '输出语言：zh 或 en（默认 zh）', en: 'Output language: zh or en (default zh)' },
        },
    },
    persist_artifact: {
        desc: { zh: '将生成的产物保存入库，带版本谱系追踪。', en: 'Save a generated artifact with version-lineage tracking.' },
        params: { session_id: { zh: 'Agent 会话 ID', en: 'Agent session UUID' } },
    },
    retrieve_diagram_template: {
        desc: { zh: '在已索引的图集库中按意图检索最相关模板（top-k 带相关度分数），优先复用而非从零生成。', en: 'Retrieve the most relevant indexed diagram templates for an intent (top-k with scores) — prefer reuse over from-scratch generation.' },
        params: {
            intent: { zh: '想画什么的自然语言描述', en: 'Natural-language description of what to draw' },
            engine: { zh: '限定引擎，留空不限', en: 'Restrict to an engine; empty = any' },
            style_ref_id: { zh: '风格参考模板 ID（激活风格路检索）', en: 'Style-reference template ID (activates style-path retrieval)' },
            tags: { zh: '标签过滤（AND 语义）', en: 'Tag filter (AND semantics)' },
            top_k: { zh: '返回上限（默认 6，最大 20）', en: 'Max results (default 6, cap 20)' },
        },
    },
    borrow_diagram_style: {
        desc: { zh: '提取某模板的风格特征摘要（颜色/形状/布局/主题），供生成新图时套用同款风格。', en: "Extract a template's style fingerprint (colors/shapes/layout/theme) to reuse when generating." },
        params: { template_id: { zh: '模板 ID（通常来自模板检索命中）', en: 'Template UUID (usually from template retrieval)' } },
    },
    explain_diagram: {
        desc: { zh: '对图表源码给出简短解释：节点角色、关键路径、整体意图。', en: 'Short explanation of diagram source: node roles, key paths, overall intent.' },
        params: {
            engine: { zh: '引擎类型', en: 'Engine type' },
            source: { zh: '引擎源码', en: 'Diagram source' },
        },
    },
    generate_diagram_source: {
        desc: { zh: '为指定引擎生成可直接渲染的图表 DSL 源码并注入画布——生成新图的唯一通道。', en: 'Generate renderable diagram DSL for an engine and inject it into the canvas — the sole channel for creating diagrams.' },
        params: {
            engine: { zh: '目标引擎', en: 'Target engine' },
            intent: { zh: '用户诉求的自然语言描述', en: 'Natural-language intent' },
            chart_type: { zh: '图表类型（flowchart / sequence / class / state / er / callgraph / dag…），引导布局', en: 'Chart type (flowchart / sequence / class / state / er / callgraph / dag…) to guide layout' },
            context: { zh: '其它工具返回的事实摘要（调用图、模板、符号详情等）', en: 'Facts from other tools (call graphs, templates, symbol details…)' },
            style_hint: { zh: '风格指引，通常取 borrow_diagram_style 的风格指纹', en: "Style hint, usually borrow_diagram_style's fingerprint" },
        },
    },
    modify_diagram_source: {
        desc: { zh: '对已有图做增量修改并把新源码注入画布——改图的唯一通道；drawio / excalidraw 支持按元素精确直改。', en: 'Incrementally modify an existing diagram and inject the new source — the sole edit channel; element-precise patches for drawio / excalidraw.' },
        params: {
            engine: { zh: '引擎类型', en: 'Engine type' },
            current_source: { zh: '当前编辑器完整源码兜底值；已传 diagram_set_id 时无需重复', en: 'Fallback full source; unnecessary when diagram_set_id is given' },
            instruction: { zh: '修改指令，如「加一个退款状态，连到已支付」', en: 'Edit instruction, e.g. "add a Refunded state linked to Paid"' },
            cell_patches: { zh: 'drawio 直改模式：JSON 数组，按 cell_id 精确改样式/文字', en: 'drawio direct mode: JSON array of precise per-cell style/text patches' },
            element_patches: { zh: 'excalidraw 直改模式：JSON 数组，按元素 id 改样式/文字/位置或增删', en: 'excalidraw direct mode: JSON array of per-element style/text/move/add/delete patches' },
            current_ir: { zh: 'drawio 专用：当前图的 Semantic IR JSON', en: 'drawio only: current Semantic IR JSON' },
            diagram_set_id: { zh: '当前图集 ID（优先传，服务端读取权威源码）', en: 'Diagram set ID (preferred; server reads the authoritative source)' },
        },
    },
    save_diagram: {
        desc: { zh: '把当前生成/编辑好的图保存到用户 Bucket（用户级草稿：不绑项目、未发布）。', en: 'Save the current diagram to the user bucket (user-level draft: unbound to projects, unpublished).' },
        params: {
            name: { zh: '图名（用户指定）', en: 'Diagram name' },
            engine: { zh: '图的引擎', en: 'Engine' },
            source: { zh: '图的 DSL 源码', en: 'Diagram DSL source' },
            ir: { zh: 'drawio 专用：上一步返回的 Semantic IR', en: 'drawio only: Semantic IR from the previous step' },
            description: { zh: '可选简述', en: 'Optional description' },
        },
    },
    // ── 平台 ──────────────────────────────────────────────────────────────
    list_projects: {
        desc: { zh: '列出当前用户拥有的项目/代码集：名称、ID、语言、状态。', en: "List the user's own projects/codesets: name, ID, language, status." },
    },
    get_project_summary: {
        desc: { zh: '获取项目详细摘要：名称、语言、Job 统计等。', en: 'Detailed project summary: name, language, job statistics.' },
    },
    switch_project_context: {
        desc: { zh: '切换当前项目上下文，后续工具调用以该项目为目标。', en: 'Switch the active project context for subsequent tool calls.' },
        params: { project_id: { zh: '要切换到的项目 ID', en: 'Project ID to switch to' } },
    },
    request_page_action: {
        desc: { zh: '请求前端执行当前页面的白名单动作（如切换 tab / 视图），前端校验白名单后执行。', en: 'Ask the frontend to run a whitelisted page action (switch tab/view); the frontend validates before executing.' },
        params: {
            action_id: { zh: '页面动作 ID（必须在白名单内）', en: 'Page action ID (must be whitelisted)' },
            params: { zh: '动作参数键值对', en: 'Action parameters (key-value)' },
        },
    },
    recall_memory: {
        desc: { zh: '回忆用户级/项目级记忆：语义向量优先检索，必要时关键词回退。', en: 'Recall user/project memories — semantic vector search first, keyword fallback.' },
        params: {
            query: { zh: '搜索关键词，留空返回最近记忆', en: 'Query; empty returns recent memories' },
            limit: { zh: '返回数量（默认 10）', en: 'Result count (default 10)' },
            scope: { zh: '范围：user / project（默认 user）', en: 'Scope: user / project (default user)' },
            project_id: { zh: '项目级记忆的项目 ID（scope=project 必填）', en: 'Project ID (required when scope=project)' },
            kind: { zh: '类型：preference / insight / correction / conclusion / note', en: 'Kind: preference / insight / correction / conclusion / note' },
        },
    },
    save_memory: {
        desc: { zh: '保存用户级/项目级记忆：偏好、重要发现、纠偏、分析结论等。', en: 'Save a user/project memory: preferences, findings, corrections, conclusions.' },
        params: {
            title: { zh: '记忆标题（简洁描述）', en: 'Memory title (concise)' },
            content: { zh: '记忆内容（详细信息）', en: 'Memory content (details)' },
            type: { zh: '兼容旧参数：preference / insight / note / context（默认 note）', en: 'Legacy kind param: preference / insight / note / context (default note)' },
            kind: { zh: '类型：preference / insight / correction / conclusion / note', en: 'Kind: preference / insight / correction / conclusion / note' },
            scope: { zh: '范围：user / project（默认 user）', en: 'Scope: user / project (default user)' },
            project_id: { zh: '项目级记忆的项目 ID（scope=project 必填）', en: 'Project ID (required when scope=project)' },
            source: { zh: '来源：auto / confirmed（默认 confirmed）', en: 'Source: auto / confirmed (default confirmed)' },
            tags: { zh: '标签列表', en: 'Tags' },
        },
    },
    list_skills: {
        desc: { zh: '列出可按需调用的 skill（playbook）清单，可按目标类型/类别过滤。', en: 'List on-demand skills (playbooks), filterable by target type and category.' },
        params: {
            target_type: { zh: '目标类型过滤：codeset / document / draw（留空返回全部）', en: 'Target-type filter: codeset / document / draw (empty = all)' },
            category: { zh: '类别过滤：analysis / generation / exploration / custom（留空返回全部）', en: 'Category filter: analysis / generation / exploration / custom (empty = all)' },
        },
    },
    use_skill: {
        desc: { zh: '按 slug 把某个 skill 的方法论 playbook 拉进当前上下文（渐进式披露），据此自我规划后续步骤。', en: "Pull a skill's playbook into context by slug (progressive disclosure) and plan next steps from it." },
        params: { slug: { zh: 'skill slug（可先用 list_skills 查询）', en: 'Skill slug (see list_skills)' } },
    },
    list_routine_handlers: {
        desc: { zh: '列出平台预制的确定性例程 handler（key / 标题 / 说明 / 参数），用于创建纯规则定时任务。', en: 'Built-in deterministic routine handlers (key/title/description/params) for rule-based scheduled tasks.' },
    },
    list_routines: {
        desc: { zh: '列出当前用户全部定时例程：状态、调度、下次触发、连续失败数。', en: "All the user's routines: status, schedule, next run, consecutive failures." },
    },
    create_routine: {
        desc: { zh: '创建定时例程（agentic 或 handler）；创建前需向用户确认内容与调度。', en: 'Create a routine (agentic or handler); requires user confirmation of content and schedule first.' },
        params: {
            name: { zh: '例程名称', en: 'Routine name' },
            kind: { zh: 'agentic 或 handler', en: 'agentic or handler' },
            prompt: { zh: 'agentic：到点执行的自包含指令', en: 'agentic: self-contained instruction to run' },
            skills: { zh: 'agentic：要加载的 skill slug 列表', en: 'agentic: skill slugs to load' },
            handler_key: { zh: 'handler：预制 handler 的 key（见 list_routine_handlers）', en: 'handler: built-in handler key (see list_routine_handlers)' },
            params_json: { zh: 'handler：参数 JSON 对象字符串', en: 'handler: params as a JSON object string' },
            schedule_kind: { zh: 'cron / interval / once', en: 'cron / interval / once' },
            schedule_expr: { zh: 'cron 表达式（5 段）/ 间隔（如 2h）/ RFC3339 时刻', en: 'Cron expression (5 fields) / interval (e.g. 2h) / RFC3339 time' },
            timezone: { zh: 'IANA 时区，如 Asia/Singapore（默认 UTC）', en: 'IANA timezone, e.g. Asia/Singapore (default UTC)' },
            repeat_times: { zh: '运行几次后停（不填 = 永远）', en: 'Stop after N runs (empty = forever)' },
        },
    },
    pause_routine: {
        desc: { zh: '暂停定时例程：停止后续触发，保留配置与历史。', en: 'Pause a routine: stop future triggers, keep config and history.' },
    },
    resume_routine: {
        desc: { zh: '恢复已暂停的例程，重算下次触发时间。', en: 'Resume a paused routine and recompute its next run.' },
    },
    delete_routine: {
        desc: { zh: '删除定时例程（不可恢复，调用前需向用户确认）。', en: 'Delete a routine (irreversible; confirm with the user first).' },
    },
    trigger_routine_now: {
        desc: { zh: '立即手动触发例程执行一次，不影响正常调度。', en: 'Trigger one immediate run without affecting the normal schedule.' },
    },
    // ── 检索 ──────────────────────────────────────────────────────────────
    hybrid_retrieve: {
        desc: { zh: '三路混合检索：向量语义 + 全文关键词 + 图谱邻居扩展，RRF 融合排序返回最相关实体；未配置 embedding 时自动退化为关键词 + 图谱。', en: 'Three-way hybrid retrieval — vector, full-text, graph-neighbor — fused with RRF; degrades gracefully to keyword + graph without embedding credentials.' },
        params: {
            query: { zh: '自然语言检索意图', en: 'Natural-language retrieval intent' },
            top_k: { zh: '融合结果数量（默认 10）', en: 'Fused result count (default 10)' },
        },
    },
}

export function toolDesc(name: string, fallback: string, zh: boolean): string {
    const entry = TOOL_I18N[name]
    if (!entry) return fallback
    return zh ? entry.desc.zh : entry.desc.en
}

export function paramDesc(toolName: string, paramName: string, fallback: string, zh: boolean): string {
    const text = TOOL_I18N[toolName]?.params?.[paramName] ?? COMMON_PARAMS[paramName]
    if (!text) return fallback
    return zh ? text.zh : text.en
}
