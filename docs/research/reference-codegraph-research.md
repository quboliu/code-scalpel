# CodeGraph 深度调研报告

> 调研对象：`@colbymchenry/codegraph` v0.9.4
> 调研日期：2026-05-25
> 调研者：code-scalpel 团队（dev-time 调研，非产品改造）
> 语言：新加坡中文
> 仓库根目录：`reference/项目参考/codegraph/`

---

## 0. 一句话总结

CodeGraph 是一款**本地优先（local-first）的代码知识图谱工具**，用 tree-sitter 把任意主流语言的代码静态抽取成 SQLite 数据库（符号节点 + 关系边 + FTS5 全文索引），再以 **MCP server** 形式暴露给 Claude Code / Cursor / Codex / opencode / Hermes 等编码 agent，使 agent 能用 2-5 次工具调用完成"X 怎么到 Y"的代码探索，平均 **省 35% cost、57% tokens、46% wall-clock、71% tool calls**（v0.9.4 实测，README 第 81-95 行）。

它的本质不是"代码搜索引擎"，而是**给 agent 用的预构建检索索引** —— 它显式承认自己的优化目标是"让 agent **少调 Read/Grep**，不是让生成更便宜"（CLAUDE.md `Retrieval performance` 段）。

---

## 1. 项目定位与价值主张

### 1.1 它解决的核心问题

主流 agent（Claude Code、Cursor 等）在面对"X 怎么实现的"这类**架构理解/调用流程**问题时，会反复 fan-out 起 Explore sub-agent，跑 grep + Read 循环；token 主要烧在**发现阶段**，而不是最后那一两个有效文件的读取。CodeGraph 把这层发现工作**前置静态化**，agent 只需要一次 `codegraph_trace` / `codegraph_context` 就拿到 entry points + callers + callees + 源码片段，**零 file read**完成回答。

### 1.2 价值主张（README 第 5 行 + 第 83 行）

- **~35% cheaper** —— Cost 节省
- **~70% fewer tool calls** —— Tool 调用次数节省
- **100% local** —— 零云端依赖，零 API key，纯 SQLite

### 1.3 它**不**做的事（自我克制）

- **不做语义嵌入 / RAG**：抽取是 deterministic AST，不走 LLM summarization（CLAUDE.md `Project Overview` 第一段）
- **不做正确性校验**：交给 tsc / 测试 / lint（`server-instructions.ts:68`）
- **不做需求/UX 推导**：CLAUDE.md `House rules` 显式声明 "CodeGraph provides code context, not product requirements"

这种自我克制让它在"调试式 agent"与"功能开发式 agent"之间，**专注于前者**，是合理的产品边界。

---

## 2. 顶层架构

### 2.1 分层 pipeline（来源：`CLAUDE.md` Architecture 段）

```
files → ExtractionOrchestrator (tree-sitter)
              ↓
       DB (nodes / edges / files)
              ↓
       ReferenceResolver (imports + name match + framework patterns)
              ↓
       GraphQueryManager / GraphTraverser (callers / callees / impact)
              ↓
       ContextBuilder (markdown / JSON for AI)
```

### 2.2 公共 API 入口

唯一对外门面 = `src/index.ts`（`CodeGraph` 类，948 行）。三类消费者都走这同一入口：

| 消费者 | 入口 |
|---|---|
| Library 用户 | `import CodeGraph from '@colbymchenry/codegraph'` |
| CLI 用户 | `src/bin/codegraph.ts`（commander） |
| Agent | `src/mcp/index.ts`（MCP server） |

`CodeGraph` 类的关键方法：`init` / `open` / `close` / `indexAll` / `sync` / `searchNodes` / `getCallers` / `getCallees` / `getImpactRadius` / `buildContext` / `watch` / `unwatch`（README 第 401-418 行）。

### 2.3 模块布局（基于实际目录扫描）

```
src/
├── bin/           CLI 入口 + node 版本检查
├── context/       ContextBuilder + formatter
├── db/            DatabaseConnection / QueryBuilder / schema.sql
├── extraction/    tree-sitter wrapper + 18 个语言 extractor
│   ├── languages/   (c-cpp / csharp / dart / go / java / javascript / kotlin / lua / luau / pascal / php / python / ruby / rust / scala / swift / typescript)
│   ├── wasm/        tree-sitter grammar wasm
│   ├── svelte-extractor.ts  非 tree-sitter 单独处理
│   ├── vue-extractor.ts
│   ├── liquid-extractor.ts
│   └── dfm-extractor.ts     Delphi form
├── graph/         BFS / DFS / impact radius / path finding
├── installer/     多 agent 安装器（核心借鉴点）
│   ├── targets/    每个 agent 一个文件
│   ├── instructions-template.ts  agent-agnostic 指令文本
│   └── config-writer.ts
├── mcp/           MCP server + tools + transport
├── resolution/    ReferenceResolver + frameworks/
├── search/        FTS5 query parser
├── sync/          FileWatcher（native FSEvents/inotify/RDCW）
└── ui/            terminal shimmer 进度
```

特别注意：**抽取层不全是 tree-sitter**。Svelte/Vue/Liquid/Delphi 走的是各自手写 extractor —— 这说明作者承认 "一个 grammar 打天下" 是不现实的，复杂模板/组件语言留出了逃生通道。

---

## 3. 核心能力 —— "代码知识图谱"是怎么构建的

### 3.1 数据模型（来源：`src/db/schema.sql`，151 行）

四张核心表 + 一张 FTS 虚拟表：

| 表 | 角色 | 关键字段 |
|---|---|---|
| `nodes` | 符号节点 | id / kind / name / qualified_name / file_path / language / start_line / end_line / signature / decorators / type_parameters |
| `edges` | 关系边 | source / target / kind / metadata / line / col / **provenance** |
| `files` | 已索引文件 | path / content_hash / language / size / modified_at / node_count |
| `unresolved_refs` | 待解析引用 | from_node_id / reference_name / reference_kind / candidates |
| `nodes_fts`（VIRTUAL） | FTS5 全文索引 | name / qualified_name / docstring / signature |

### 3.2 NodeKind / EdgeKind 词表（来源：`CLAUDE.md` 与 `src/types.ts`）

**NodeKind**（22 种）：`file` `module` `class` `struct` `interface` `trait` `protocol` `function` `method` `property` `field` `variable` `constant` `enum` `enum_member` `type_alias` `namespace` `parameter` `import` `export` `route` `component`

**EdgeKind**（12 种）：`contains` `calls` `imports` `exports` `extends` `implements` `references` `type_of` `returns` `instantiates` `overrides` `decorates`

**关键设计**：词表是**封闭**的、跨语言**统一**的。这是它能跨 19 种语言提供一致检索体验的基础 —— Java `extends`、TypeScript `extends`、Python class 继承 都统一到 `extends` 这个 EdgeKind 上。

### 3.3 静态边 + 合成边（synthesized edge）

`edges.provenance` 字段是关键设计：

- 静态 tree-sitter 抽得的边 = `provenance: null`
- 跨动态分发桥接得的边 = `provenance: 'heuristic'`，metadata 里带 `synthesizedBy` 标签

目前已落地的合成器（`CLAUDE.md` Dynamic-dispatch 段）：

1. **callback / observer**
2. **EventEmitter**
3. **React re-render**：`setState → render`
4. **JSX child**：`render → 子组件`
5. **Django ORM descriptor**

合成边的关键约束（必须读懂的工程纪律）：

> **Principle: partial coverage is WORSE than none**

—— 桥接一个边界但不桥下一个，反而会把 agent 引到一个半通的桥上、然后 fall back 到 Read。实测 Excalidraw 上：单做 react-render 让 Read 数从 9-10 **涨到** 5-7，必须同时做 jsx-child 才能压回到 0-1。

这是一个**反直觉**的工程经验，值得 code-scalpel 在做任何 agent-facing retrieval 时引以为戒。

### 3.4 索引流程

1. **Extraction**：tree-sitter 解析 → 提 nodes + edges（含未解析的 `unresolved_refs`）
2. **Resolution**：`ReferenceResolver` 接力解析：
   - `import-resolver.ts`（含 `path-aliases.ts` 处理 tsconfig paths、cargo workspace member globs）
   - `name-matcher.ts`
   - `frameworks/`（14 个 web 框架，输出 `route` 节点和 `references` 边）
3. **Auto-sync**：`FileWatcher` 用 OS 原生事件（FSEvents/inotify/RDCW），2 秒 debounce，只过滤源码文件，**增量** 同步

### 3.5 文件过滤（零配置的关键）

CodeGraph **没有任何配置文件**（README 第 422-440 行）。规则：

- 直接读 `.gitignore`（git 仓库走 git 自身，非 git 仓库自己解析嵌套 `.gitignore`）
- 文件 > 1 MB 跳过（minified bundle / vendor blob）
- 扩展名 → 语言 自动映射，无需注册

这是个**正确的工程选择**：让维护成本几乎归零。

---

## 4. 多 Agent 安装器架构（**最值得借鉴的部分**）

这是 CodeGraph 与 code-scalpel 的 [[project_unify_skill_set]] / sync-agentic 设计最直接相关的部分。

### 4.1 抽象层（`src/installer/targets/types.ts`）

每个 agent 实现一个 `AgentTarget` 接口：

```ts
interface AgentTarget {
  readonly id: TargetId;           // 'claude' | 'cursor' | 'codex' | 'opencode' | 'hermes'
  readonly displayName: string;
  readonly docsUrl?: string;
  supportsLocation(loc: Location): boolean;  // 'global' | 'local'
  detect(loc: Location): DetectionResult;
  install(loc: Location, opts: InstallOptions): WriteResult;
  uninstall(loc: Location): WriteResult;         // 必须是 install 的精确反操作
  printConfig(loc: Location): string;            // 干跑、只返字符串、不写盘
  describePaths(loc: Location): string[];
  wireProjectSurfaces?(): WriteResult;           // 由 `codegraph init` 调用
}
```

**新增一个 agent = 一个新文件 + registry.ts 加一行**（`types.ts:6-9` 的注释明说）。

### 4.2 注册表（`src/installer/targets/registry.ts`）

```ts
export const ALL_TARGETS: readonly AgentTarget[] = Object.freeze([
  claudeTarget, cursorTarget, codexTarget, opencodeTarget, hermesTarget,
]);
```

注册顺序 = multiselect prompt 顺序 = `--target=all` 顺序 —— **顺序稳定性被显式承诺**。

### 4.3 `--target` 解析（`registry.ts:60-85`）

| 值 | 含义 |
|---|---|
| `auto` | 取所有 `detect().installed === true` 的 target；都没装就回退 `claude` |
| `all` | 所有 target |
| `none` | 空列表（编排器跳过写入） |
| csv | `claude,cursor,...` 显式指定，未知 id 抛错 |

### 4.4 各 target 的差异（重要细节）

| Target | MCP 配置位置 | 配置格式 | 指令文件 | 备注 |
|---|---|---|---|---|
| **Claude Code** | `~/.claude.json` | JSON `{mcpServers:...}` | `~/.claude/CLAUDE.md` | 有 `~/.claude/settings.json` permissions 概念，可写 auto-allow |
| **Cursor** | `~/.cursor/mcp.json` 或 `./.cursor/mcp.json` | JSON `{mcpServers:...}` | `./.cursor/rules/codegraph.mdc`（仅 local，带 YAML frontmatter） | **必须注入 `--path` 参数**，否则 cwd 错 |
| **Codex CLI** | `~/.codex/config.toml` | TOML `[mcp_servers.codegraph]` | `~/.codex/AGENTS.md` | 不支持 local（`supportsLocation('local') === false`） |
| **opencode** | `~/.config/opencode/opencode.jsonc` | JSONC `mcp.codegraph` | `~/.config/opencode/AGENTS.md` | **走 `jsonc-parser` 保留用户注释**，`mcp.<name>` 而非 `mcpServers` |
| **Hermes Agent** | （未深读，但同登记） | — | — | 第五个 target |

**配置格式三家不同**：JSON / TOML / JSONC，且 opencode 的 schema key 与 Claude/Cursor 完全不一样（`mcp` vs `mcpServers`，且 `command` 是 string array）。这种 schema 异构性是 sync-agentic 类工具**必须正面处理**的本质问题。

### 4.5 Cursor 的特殊处理（`cursor.ts:11-31` 注释）

这是一个真实生产坑 —— Cursor 启动 MCP 子进程时：
- cwd **不是** workspace root
- MCP `initialize` 不传 `rootUri` / `workspaceFolders`

结果是 codegraph server 找不到 `.codegraph/`，每个 tool call 报 "not initialized"。CodeGraph 的解法是 **install 时把 `--path` 烤进 args**：
- `local` install：写死绝对路径
- `global` install：写 `${workspaceFolder}` 占位符让 Cursor 自己展开

这是个**只有真的把所有 agent 都跑过一遍才会知道的细节** —— 对我们做 sync-agentic 类工作的人是非常具体的警示。

### 4.6 Codex 的 TOML 序列化（`installer/targets/toml.ts`，154 行）

作者**手写了一个窄范围的 TOML 序列化器**，只处理 `[mcp_servers.codegraph]` 这一个 dotted-key table。理由：

- 不引入 TOML 依赖（依赖列表里只有 `jsonc-parser` 一个解析库）
- 兄弟 table 和 `[[array_of_tables]]` **逐字保留**
- 幂等：byte-equal 重跑要返回 `unchanged`

这种"窄范围、保留兄弟、幂等"是 sync-agentic 必须做到的，不能用通用 TOML 库 round-trip（注释会丢、缩进会变、字段顺序会乱）。

### 4.7 opencode 的 JSONC 处理（`opencode.ts`）

走 `jsonc-parser` 的 `modify` + `applyEdits` API，**外科手术式编辑** —— 用户的 `//` 注释和 `/* */` 块注释在 install / re-install / uninstall round-trip 中存活。这也是 sync-agentic 必读样板。

### 4.8 幂等性 & 测试

`installer-targets.test.ts` 是参数化测试，**~47 条 contract test**，覆盖：

1. install 是幂等的
2. install 不破坏兄弟项（写 mcp 不动其他 mcp server，写 permissions 不动其他权限）
3. uninstall 是 install 的精确反操作
4. byte-equal 重跑返回 `action: 'unchanged'`
5. Codex 部分状态恢复（half-written 文件能识别和清理）

这是个**测试驱动的契约边界** —— CodeGraph 显式声明 "All installer changes need matching coverage in installer-targets.test.ts"（CLAUDE.md `Multi-agent installer` 段尾）。

### 4.9 共享工具（`src/installer/targets/shared.ts`，206 行）

抽出的复用函数：

- `atomicWriteFileSync` —— 防写半的临时文件 + rename
- `getMcpServerConfig` —— 标准 MCP server 配置 JSON 生成
- `removeMarkedSection` / `replaceOrAppendMarkedSection` —— 基于 `<!-- CODEGRAPH_START --> ... <!-- CODEGRAPH_END -->` 标记的 markdown 段管理
- `readJsonFile` / `writeJsonFile` / `jsonDeepEqual` —— JSON 工具

**Marker 段管理** 是另一个 sync-agentic 必读模式 —— 写入 markdown 必须能被精确移除而不影响兄弟内容。

### 4.10 指令模板的统一（`src/installer/instructions-template.ts`，65 行）

所有 agent 写入的指令文本**正文是同一份**，只有目标文件名 + 可选 frontmatter 不同。这是 [[project_unify_skill_set]] "一份内容多处投射" 思路的**最简实现**。

注释里有个值得记住的反思：

> "earlier versions prescribed Claude-specific 'spawn an Explore agent' and confused other agents"

—— 第一版按 Claude Code 的术语写，到 Cursor / Codex 上字面没意义。最终改成 agent-agnostic 的 "trust codegraph results, don't re-verify with grep"。

---

## 5. MCP Server —— Agent 视角的接口

### 5.1 暴露的 10 个工具（`src/mcp/tools.ts`，2469 行；`server-instructions.ts`）

| Tool | 用途 |
|---|---|
| `codegraph_search` | 按名字找符号（FTS5） |
| `codegraph_context` | **PRIMARY** —— 组合 search + node + callers + callees 一次返回 |
| `codegraph_trace` | "X 怎么到 Y" 调用路径，每一跳带 body inline，跨动态分发跳 |
| `codegraph_callers` / `codegraph_callees` | 单跳调用 |
| `codegraph_impact` | 影响半径（blast radius） |
| `codegraph_node` | 单个符号的源码 / 签名 / docstring |
| `codegraph_explore` | 多个相关符号源码一次拿（按 file 分组） |
| `codegraph_files` | 索引文件树 |
| `codegraph_status` | 索引健康 / 统计 |

### 5.2 Server initialize instructions（`src/mcp/server-instructions.ts`，69 行）

通过 MCP `initialize` response 回传给 agent —— **这是 agent 看到的第一份 codegraph playbook**，并显式注释 "MCP clients (Claude Code, Cursor, opencode, LangChain, OpenAI Agent SDK) surface this text in the agent's system prompt automatically"。

内容设计三要素（注释自陈）：

1. **Tool selection by intent**（哪个问题用哪个 tool）
2. **Common chains**（refactor planning = X then Y）
3. **Anti-patterns**（不要 grep first；不要 search + node 链；不要 loop node；不要查刚改过的文件）

### 5.3 工具描述、初始化指令、Cursor `.mdc`、安装器模板 —— **必须同步**

`CLAUDE.md` 的 House rules 显式声明：

> "When changing what the MCP tools do or how agents should use them, update **all three** of `src/mcp/server-instructions.ts`, `src/installer/instructions-template.ts`, and `.cursor/rules/codegraph.mdc`"

这是个**典型的 fan-out 文档同步纪律** —— code-scalpel 类 agent harness 也会遇到（CLAUDE.md / AGENTS.md / cursor rules / server-instructions 文案要一致）。

### 5.4 Explore budget 的工程纪律

`src/mcp/tools.ts` 里两个函数按仓库大小做预算分级：

| 仓库 size | files | explore calls | chars/call | per-file |
|---|---|---|---|---|
| express (small) | 147 | 1 | 18K | 3800 |
| excalidraw / django (medium) | 643-3043 | 2 | 28K | 6500 |
| vscode (large) | 10446 | 3 | 35K | 7000 |
| ~20k | — | 4 | 38K | 7000 |
| ~40k+ | — | 5 | 38K | 7000 |

`getExploreBudget(fileCount)`：`<500→1, <5000→2, <15000→3, <25000→4, ≥25000→5`（最多 5）

**核心 invariant**：

> 更大 tier 的 `maxCharsPerFile` 不能比小 tier 小

历史 bug：`<5000` tier 用了 2500，比 `<500` 的 3800 还小，导致 Excalidraw 的 415KB `App.tsx` 一次 explore 只回 < 1% 内容，agent 立刻 fall back 到 Read。这是 retrieval pipeline 的**单调性原则** —— 任何输出预算的 size 分级必须保持单调。

### 5.5 输出文案纪律

Explore 输出**绝不能告诉 agent "use Read"**，必须 steer 到下一次 `codegraph_explore` 且明确说 "treat returned source as already Read"。

---

## 6. 调用流程（`How It Works`，README 第 296-326 行）

```
Claude Code: "How does a request reach the database?"
   ↓
CodeGraph MCP Server: context · trace · explore · callers · callees · impact
   ↓
SQLite knowledge graph: symbols · edges · files · FTS5
```

1. **Extraction** —— tree-sitter 解析 AST
2. **Storage** —— SQLite `.codegraph/codegraph.db`
3. **Resolution** —— 函数调用 → 定义、import → 源文件、继承、框架特定模式
4. **Auto-Sync** —— OS 原生文件事件 + 2 秒 debounce + 仅源码文件 + 增量同步

---

## 7. 技术栈与构建

### 7.1 运行时（来源：`package.json` 与 `BUNDLING.md`）

- **Node**：`>=20.0.0 <25.0.0`（Node 25 硬退出 —— `src/bin/node-version-check.ts`）
- **TypeScript**：`^5.0.0`
- **测试**：`vitest ^2.1.9`
- **打包**：纯 `tsc` + 一个 inline `node -e` copy-assets 脚本（**没用 webpack / esbuild / rollup**）

### 7.2 关键依赖

| 包 | 用途 |
|---|---|
| `web-tree-sitter` + `tree-sitter-wasms` | 多语言 AST 解析 |
| `@clack/prompts` | 安装器的交互式 CLI |
| `commander` | CLI 路由 |
| `jsonc-parser` | opencode JSONC 外科手术编辑 |
| `picomatch` + `ignore` | gitignore 匹配 |
| `fast-string-width` / `fast-wrap-ansi` / `sisteransi` | terminal UI |

**值得注意的非依赖**：

- **没用 better-sqlite3 / node-sqlite3-wasm 作为 runtime dep** —— 0.9.x 起用 Node 22.5+ 内置的 `node:sqlite`，因此 dependencies 里干净（注：`@types/better-sqlite3` 还在 devDependencies，是兼容旧代码的类型遗留）
- **没用 TOML 库** —— 手写窄范围 serializer

依赖列表里几乎都是"小、纯 JS、可信"的包 —— 这是 local-first 工具应有的克制。

### 7.3 分发架构（`BUNDLING.md`）

CodeGraph 真正解决的分发难题：

- **打包自带 Node runtime** —— 用户机器装不装 Node 都不影响
- **零 native addon** —— `better-sqlite3` 换成 `node:sqlite`（Node 22.5+ 内置）后，全是纯 JS / wasm
- **跨平台一台机器全打** —— 6 个 target（darwin-arm64 / darwin-x64 / linux-x64 / linux-arm64 / win32-x64 / win32-arm64），都能在 1 台 Linux runner 上打

分发渠道：

1. **`curl | sh`**（`install.sh`）—— VPS 友好
2. **npm**（`scripts/npm-shim.js`）—— 主包是 thin shim，按 platform `optionalDependencies` 装具体 bundle
3. **`irm | iex`**（`install.ps1`）—— Windows
4. Homebrew / Scoop（TODO）

**Bundle 结构**：

```
codegraph-<target>/
  node | node.exe
  lib/
    dist/         (compiled app + tree-sitter .wasm + schema.sql)
    node_modules/ (production deps only)
  bin/
    codegraph | codegraph.cmd
```

### 7.4 SQLite backend selection

代码里有 fallback 链（`src/db/`）：

1. 优先 `better-sqlite3`（native）—— 旧版路径
2. 没装就 fall back `node-sqlite3-wasm`（**慢路径**）
3. 0.9.x bundle 用 `node:sqlite`（Node 22.5+ 内置，**真 SQLite，支持 WAL**）

`codegraph status` 会告诉用户当前用哪条 —— 这是个**透明可观测性**的小细节。

### 7.5 Windows 验证制度

CLAUDE.md `Windows validation (Parallels + SSH)` 段：作者真的有 Windows VM，每个 Windows PR 都通过 SSH 真机跑测。这种**真平台验证而不是 mock** 的纪律值得记。

---

## 8. 性能与基准 —— 它怎么证明自己有用

### 8.1 公开 benchmark（README + `docs/benchmarks/`）

7 个真实开源仓库 × 7 种语言，每个仓库 1 个架构问题，with vs without codegraph，**4 runs / arm，取中位数**：

| Codebase | Cost | Tokens | Time | Tool calls |
|---|---|---|---|---|
| VS Code (TS, ~10k files) | 26% ↓ | 78% ↓ | 52% ↓ | 85% ↓ |
| Excalidraw (TS, ~640) | 52% ↓ | 90% ↓ | 73% ↓ | 96% ↓ |
| Django (Python, ~3k) | 12% ↓ | 36% ↓ | 19% ↓ | 53% ↓ |
| Tokio (Rust, ~790) | 82% ↓ | 86% ↓ | 71% ↓ | 92% ↓ |
| OkHttp (Java, ~645) | 2% ↓ | 13% ↓ | 31% ↓ | 45% ↓ |
| Gin (Go, ~110) | 21% ↓ | 34% ↓ | 27% ↓ | 40% ↓ |
| Alamofire (Swift, ~110) | 47% ↓ | 64% ↓ | 48% ↓ | 83% ↓ |

观察：

- **越大的仓库收益越大**（VS Code 78% tokens vs Gin 34% tokens）
- **OkHttp 是负面案例之一**（2% cost）—— 作者诚实保留了它
- **机制说明**：Cost 节省 (35%) 小于 Token 节省 (57%) 的原因是 without-arm 的大部分 token 是 **cache read（便宜）**，省下的是**回合数 × 累积上下文**

### 8.2 内部的 dynamic-dispatch playbook（`docs/design/dynamic-dispatch-coverage-playbook.md`）

新增一个 language × framework 必须跑：

1. **deterministic probes** —— 用 `scripts/agent-eval/probe-{trace,node,context,explore}.mjs` 跑 trace 不断裂、节点数稳定、合成边精度抽检
2. **agent A/B** —— `scripts/agent-eval/run-all.sh <repo> "<Q>"`，**≥2 runs / arm**（run-to-run 方差大，n=1 不能下结论）
3. **pass bar**：正常 flow 问题 ≈ 0 Read/Grep，**比 without-codegraph 快**，且控制组无 regress

这是一份**很严肃的 retrieval-quality 评估方法论**，值得 code-scalpel 在做 Code Agent / Draw Agent 时直接借鉴。

### 8.3 Excalidraw worked example（CLAUDE.md 末尾）

| Stage | duration | Read | Grep | codegraph |
|---|---|---|---|---|
| Without codegraph | 115-139s | 9-10 | 10-11 | 0 |
| Broken（explore-budget regression）| 131-139s | 5-10 | 3-5 | 6-14 |
| Fixed（budget + msgs + synthesis）| 64-112s | 0-2 | 2-4 | 3-10 |
| + trace-first steering | **51-74s** | **0-2** | 0-4 | **3-4** |

这是非常诚实的"踩坑 - 修复 - 再 A/B"全记录。

---

## 9. 测试与质量纪律

### 9.1 测试组织（`__tests__/`，约 36 个 test 文件）

- **架构契约**：`installer-targets.test.ts`（47 条契约）、`installer.test.ts`
- **抽取/解析**：`extraction.test.ts`、`resolution.test.ts`、`drupal.test.ts`、`frameworks.test.ts`、`frameworks-integration.test.ts`、`pr19-improvements.test.ts`
- **数据库**：`sqlite-backend.test.ts`、`node-sqlite-backend.test.ts`、`concurrent-locking.test.ts`、`db-perf.test.ts`
- **MCP**：`mcp-initialize.test.ts`、`mcp-roots.test.ts`、`mcp-tool-allowlist.test.ts`、`mcp-ppid-watchdog.test.ts`
- **同步/watcher**：`sync.test.ts`、`watcher.test.ts`、`watch-policy.test.ts`
- **预算**：`explore-output-budget.test.ts`
- **安全**：`security.test.ts`（路径越权）
- **eval**：`__tests__/evaluation/`（不在 `npm test`，要 `npm run eval`）

### 9.2 注重的工程纪律

- 真文件 + 真 SQLite（`fs.mkdtempSync` + `afterEach` 清理），**不 mock DB**
- Windows 平台差异显式 gate：`it.runIf(process.platform === 'win32')(...)` —— 不假设平台一致
- 命名锚定 git 历史：`pr19-improvements.test.ts` 故意保留，不允许重命名
- 47 条 installer 契约 —— 这是它能保证 5 个 agent 都不破的核心防线

### 9.3 "Don't regress" 文化

`CLAUDE.md` 整段 `Retrieval performance & dynamic-dispatch coverage (do not regress)` —— 把 retrieval quality 当成**不能 silently degrade 的产品契约**。

---

## 10. CLI 表面

```
codegraph                     # interactive installer
codegraph install/uninstall   # explicit
codegraph init / uninit       # per-project
codegraph index               # 全量
codegraph sync                # 增量
codegraph status              # 统计
codegraph query <search>      # FTS 搜
codegraph files               # 文件树
codegraph context <task>      # AI 用的 context bundle
codegraph callers/callees     # 调用关系
codegraph impact              # 影响半径
codegraph affected            # 受影响的测试文件（CI hook 友好）
codegraph serve --mcp         # MCP server
```

`codegraph affected` 是个**额外亮点** —— 拿 git diff 的改动文件，traverse import 依赖，找受影响的测试，可用于 pre-commit hook：

```bash
AFFECTED=$(git diff --name-only HEAD | codegraph affected --stdin --quiet)
[ -n "$AFFECTED" ] && npx vitest run $AFFECTED
```

这是个**把代码图谱用到 CI 加速**的方向，比纯 agent 场景更通用。

---

## 11. 不足、坑、风险点（基于实际代码客观评估）

### 11.1 已知 / 自陈不足

1. **索引滞后 ~1s**（server-instructions:66）—— file watcher debounce + sync 后才能查到刚改的代码
2. **跨文件解析是 best-effort name matching**（server-instructions:67）—— 重名/重载会返回多 candidate
3. **没有 def-use / 数据流**（Excalidraw 案例的 `canvasNonce` 残余 Read 全是这个）—— 局部变量数据流被故意不做（图会爆炸）
4. **Reactive runtime 不支持**（CLAUDE.md `Adapt the tool to the agent` 段尾）—— Halo `ReactiveExtensionClient` / MediatR / Vue Proxy 的运行时调度没有静态边，目前**故意不桥**（silent beats wrong）
5. **OkHttp 案例 2% cost** —— 在小 Java 仓库收益不明显，作者保留了这条不利数据
6. **没有语义 / RAG 检索** —— 全靠 FTS5 + 名字匹配；"找一个做 X 功能的函数"这种**模糊语义**问题它做不到
7. **Cursor 必须 install 时打 `--path`** —— 这是个由 Cursor bug 引出的临时补丁，未来 Cursor 修了反而会成包袱

### 11.2 设计层风险

1. **`provenance: 'heuristic'` 边的精度是经验校准的** —— 合成器加多了会污染调用图；目前靠 reviewer 抽检 `select … where provenance='heuristic'`，没有自动化精度门禁
2. **"low-salience wall" 的不可逾越** —— CLAUDE.md 明说：改 server-instructions / tool description 影响 agent 的 tool 选择 / query 风格 **不可靠**，所以 retrieval 改进必须"meet the agent where it already is"。这条对所有给 agent 做工具的人都是**很苦的现实约束**
3. **手写 TOML serializer** —— 现在范围窄、覆盖好；未来如果要支持更复杂的 Codex 配置（嵌套 sibling、array of tables 复杂场景）会成债

### 11.3 工程债（按 BUNDLING.md `Still TODO` + CHANGELOG）

- 代码签名缺失（macOS Gatekeeper / Windows Authenticode）
- `npm uninstall` 的 `preuninstall` hook 在 shim 包里没接上
- `src/bin/codegraph.ts` 里 Node version gate 是 vestigial（bundle 已固定 Node 24）

---

## 12. 与同类工具的关系

CodeGraph 在 `README` / `docs/` 里**没有直接对标 Sourcegraph / Cody / Aider 的 RepoMap / GitHub MCP semantic search**，所以这里不杜撰对比。

但从设计语言看，它和这些工具的差异**主要在抽取方式与索引粒度**：

- **不走 LLM summarization**（Aider RepoMap 走 LLM 浓缩）
- **不走 embedding**（Sourcegraph Cody 走 dense retrieval）
- **走 deterministic AST + 显式 EdgeKind 词表**

这条路线的代价是 **不能回答"找类似功能的函数"** 这种模糊语义，但好处是**100% local、可解释、节点 ID 稳定可缓存**。

---

## 13. 对 code-scalpel 的启发（**给我们看的部分**）

按"可直接借鉴"程度排序：

### 13.1 一等借鉴（直接 portable）

1. **`AgentTarget` 接口抽象** —— sync-agentic 应该有一个完全同构的接口：每个 dev-time agent 工具一个 target 文件，`detect` / `install` / `uninstall` / `printConfig` 全套。当前 sync-agentic 主要是 file-projection，但 install/uninstall 是缺的
2. **47 条 installer 契约测试** —— 我们的 sync-agentic 应该有同等数量的测试覆盖 idempotent / sibling preservation / uninstall reverses install / byte-equal 重跑 `unchanged`
3. **Marker-based markdown 段管理**（`<!-- CODEGRAPH_START --> ... <!-- CODEGRAPH_END -->`）—— 这是写入 CLAUDE.md / AGENTS.md / cursor rules 的**正解**，比"整段覆盖"或"diff merge"都好
4. **JSONC + `jsonc-parser` 外科手术编辑** —— 用户的 opencode 注释要存活的话只有这一条路；同理可用于 `~/.claude/settings.json` 编辑
5. **窄范围手写 TOML serializer** —— Codex `config.toml` 的写法直接抄过来用

### 13.2 二等借鉴（思路 portable）

6. **指令模板**（`instructions-template.ts`）**正文统一，目标文件名 + frontmatter 差异化** —— 与 [[project_unify_skill_set]] 完全同源思想
7. **Cursor `--path` 注入这种"跨 agent 边界 hack 必须 hardcode 在 installer 里"的纪律** —— code-scalpel 的 multi-agent layer 早晚遇到类似问题
8. **`server-instructions.ts` + `instructions-template.ts` + `.cursor/rules/codegraph.mdc` 三处同步的纪律** —— 我们的 sync-agentic / skill 系统也有这种 fan-out，需要明文规则
9. **Explore output budget 单调性原则** —— 任何按仓库 / 任务大小做预算的 retrieval 设计都该满足"更大 tier ≥ 小 tier"
10. **dynamic-dispatch 合成边的"partial coverage 更糟"原则** —— 任何半截路径都是有害的，必须 end-to-end 验证

### 13.3 方法论借鉴

11. **A/B benchmark 制度**（4 runs / arm，中位数，公开数据集）—— Draw V3 / 其他 agent 改进的"减少多少 turn / read"应该用这种方式量化
12. **dynamic-dispatch coverage playbook 那种 small / medium / large × ≥3 prompts × ≥2 runs 的验证矩阵** —— 我们做 retrieval / Code Agent 评估的标准方法

### 13.4 不该照搬的东西

- **不要走"嵌入 / RAG"** —— 至少在代码理解场景，CodeGraph 证明 AST + 显式词表足够；嵌入留给"找类似功能"这种语义模糊场景
- **不要在 retrieval 输出里告诉 agent "use Read"** —— 一旦让它 fall back，整个工具白做
- **不要假设改 server-instructions 能改 agent 的 tool choice** —— 改不动；要把 retrieval 改进做在"agent 本来就调的那个 tool"里

---

## 14. 仓库导览（速查表）

| 路径 | 看什么 |
|---|---|
| `README.md` | 用户文档、benchmark、CLI 速查 |
| `CLAUDE.md` | **工程纪律 + retrieval 哲学**（必读） |
| `BUNDLING.md` | 分发架构（vendored Node + multi-platform bundle） |
| `CHANGELOG.md` | 演进史（注意 0.7.x → 0.9.x 的 multi-agent rollout） |
| `src/index.ts` | 公共 API 入口（`CodeGraph` 类） |
| `src/types.ts` | NodeKind / EdgeKind 词表 |
| `src/db/schema.sql` | 数据模型 |
| `src/installer/targets/types.ts` | **AgentTarget 接口抽象** |
| `src/installer/targets/registry.ts` | target 注册表 |
| `src/installer/targets/{claude,cursor,codex,opencode,hermes}.ts` | 5 个 target 实现 |
| `src/installer/targets/toml.ts` | 手写 TOML serializer |
| `src/installer/targets/shared.ts` | atomic write / marker section / JSON helpers |
| `src/installer/instructions-template.ts` | agent-agnostic 指令模板 |
| `src/mcp/server-instructions.ts` | MCP initialize 时回传的 agent playbook |
| `src/mcp/tools.ts` | 10 个 MCP tool 的实现 + budget 函数 |
| `src/resolution/frameworks/` | 14 个 web 框架的路由识别 |
| `src/extraction/languages/` | 18 个语言的 tree-sitter extractor |
| `docs/benchmarks/call-sequence-analysis.md` | retrieval A/B 完整记录 |
| `docs/design/dynamic-dispatch-coverage-playbook.md` | 合成边精度验证 playbook |
| `docs/design/callback-edge-synthesis.md` | 合成边设计 |
| `__tests__/installer-targets.test.ts` | 47 条 installer 契约 |

---

## 15. 结论

> **CodeGraph 的核心知识资产是它的"retrieval 工程纪律"，而不是某个具体技术。**
> 同样的 tree-sitter + SQLite 任何人都能堆出来；但"explore budget 单调性"、"合成边 partial coverage 更糟"、"low-salience wall 改不动 agent tool choice"、"installer 47 条契约测试" 这些**踩坑得来的纪律**才是 5 个 agent 工具能持续不破的真因。

> **对 code-scalpel 的最大启发 = `src/installer/`**。
> 我们做 sync-agentic / 多 agent 投射，可以**直接拿 `AgentTarget` 接口的抽象、shared.ts 的工具集、47 条契约测试的思路、marker 段 + JSONC 外科手术 + 窄范围 TOML 三件套**。这是一份现成的、产线验证过的 multi-agent installer 实现，比从头设计省至少一个迭代周期。

---

## 附录 A：关键文件证据索引

| 论断 | 证据位置 |
|---|---|
| local-first / 无 API key | README:140 |
| 35% cheaper / 70% fewer tool calls | README:5, README:83 |
| 5 个 agent target | `src/installer/targets/registry.ts:17-23` |
| 新增 agent = 一个文件 + 一行 | `src/installer/targets/types.ts:6-9` 注释 |
| `auto` fall back 到 claude | `src/installer/targets/registry.ts:60-68` |
| Cursor `--path` 注入 | `src/installer/targets/cursor.ts:11-31` 注释 |
| Codex 不支持 local | `src/installer/targets/codex.ts:57-59` |
| TOML 手写 serializer | `src/installer/targets/toml.ts`（154 行） |
| opencode JSONC 注释存活 | `src/installer/targets/opencode.ts:25-26` 注释 |
| Marker-based section 编辑 | `src/installer/targets/shared.ts:{removeMarkedSection, replaceOrAppendMarkedSection}` |
| 47 条 installer 契约 | `CLAUDE.md` Multi-agent installer 段尾 |
| Explore budget tier 单调性 | `CLAUDE.md` Explore budget 表格 + 段尾警示 |
| Partial coverage 更糟 | `CLAUDE.md` Dynamic-dispatch coverage 段 |
| Low-salience wall | `CLAUDE.md` Adapt the tool to the agent 段 |
| NodeKind / EdgeKind 词表 | `CLAUDE.md` Architecture 段 + `src/types.ts` |
| 4 张表 + FTS5 | `src/db/schema.sql` 1-151 |
| 19+ 语言 | `src/extraction/languages/`（18 个文件） + svelte/vue/liquid/dfm 独立 extractor |
| Bundle 6 个 target | `BUNDLING.md:27-28` |
| Node version 硬限 20-25 | `package.json:engines` + `src/bin/node-version-check.ts` |
| `codegraph affected` CI 用法 | README:367-375 |
