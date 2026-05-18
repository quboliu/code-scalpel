# 05 交付总结与闭环 — Draw 折叠为单引擎

## 文档信息

- Task ID: `202605172315-draw-collapse-to-single-engine`
- 任务分级: A 级（大规模 refactor）
- 完成日期: 2026-05-17
- 上游 task: `202605172145-draw-v3-agent-redesign` + `202605172247-embedding-dim-configurable`

---

## 一、变更说明

### 改了什么

把 Draw 模块从「三引擎可选 dispatcher」收敛为「单一 Draw」：

1. 删 `_legacy/`（9 文件）、`_v2/` 整目录（V3 不引用部分直接删，V3 引用部分迁出）
2. 删 V2 专用 Next API routes `api/draw/{chat,mcp}`
3. 把 V3 引用的 V2 资源（6 components + 2 hooks + 10 engines + 4 internal lib + 2 canvas sub-components）平铺到 `draw/{components,hooks,lib}/` 通用位置
4. `_v3/` 子目录消失，原 V3 内容直接挂 `draw/{components,hooks,lib}/`
5. `DrawV3Page` 拆为 `page.tsx` (server, 含 404 判断) + `DrawShell.tsx` (client, 持有交互)
6. `AIChatV3` → `AIChat`
7. 后端 `pkg/api/drawchat` Request DTO 删 `V int` 字段、handler 删 `v != 3` 校验
8. 前端 + smoke 脚本同步删 body 里的 `v: 3`
9. 旧 URL `/draw?engine=v2/v3/legacy` 经 middleware 硬 404
10. `docs/draw-user-guide.md` 重写为单引擎说明（285 → 180 行）

### 为什么这么改

用户原则：「干净地去掉 V2，只保留 V3，然后就没必要用 v3 这个名字了」。

V3 带凭证 smoke 全集（V2/V3 chat、V4 keyword、V5 真 cosine、V6 indexer + embedding）已经在 task `202605172145` + `202605172247` 验过 ✅；事实上 V3 已能彻底取代 V2/V1。继续保留三套实现就是心智污染 + 命名暴露版本号——本任务把这个收敛掉。

### 改动了哪些文件

按 commit 拆分（5 commit）：

| Commit | 文件数 |
|---|---|
| `9c74a2e` refactor(draw) 迁出 + 删 _v2 / _legacy / api routes | 47 |
| `62c5f02` refactor(draw) _v3 提升 + 改名 DrawV3Page / AIChatV3 | 41 rename + 4 modify |
| `f240668` refactor(api) drawchat 去 v 字段 | 4 |
| `79980eb` docs(draw) user-guide 单引擎化 + 3 任务文档 | 1 (+3 task docs) |
| `2c5f5f7` fix(draw) middleware 兜底 404 | 2 |

合计 ≈ 98 文件 touch（删 50+ 移 40+ 改 8+）；净增 0 个新模块，净减 41% 代码量（draw 模块从 58 文件 → 34 文件）。

### 是否有配置变更/接口变更/数据变更

- ✅ **接口变更**：`POST /api/v1/draw-agent/chat` 请求 body 删 `v` 字段（**向后不兼容**：旧客户端发 `v: 3` 也无影响——server 不再校验、忽略多余字段；但旧客户端如果改用其他端点期望 `v` 字段的话需注意）
- ✅ **URL 变更**：`/draw?engine=v2 / v3 / legacy` 失效（HTTP 404）；只 `/draw` 一个入口
- ❌ **数据库**：0 影响
- ❌ **凭证 / 部署**：无变化

### 是否需要回滚预案

是。每个 commit 都可独立 `git revert <hash>`；最稳：
- 5 个 commit 按反序逐个 revert 完全回到 `5f301a5` 状态
- 单次回滚也能起作用（任意 commit 单独 revert）

### 已知限制

| 限制 | 影响 | 后续 |
|---|---|---|
| HTTP 404 走 middleware 而非 page.tsx `notFound()` | Next 14 已知行为；middleware 工作正常 | 等 Next 修了 page-level notFound() status code |
| smoke 脚本文件名保留 `draw-v3-smoke.mjs` | 视觉 V3 字样残留，但内容已单引擎化 | 跟随部署 namespace 一起改名（未来 prod 部署时统一） |
| docker compose project / container / network / 镜像 tag 保留 `drawv3-*` | 同上 | 同上 |
| `codesets/[id]/graph/_v2/` 等其他模块仍有 V 命名 | 跨模块议题，与 draw 无关 | 独立任务 |

---

## 二、闭环验收

### 需求是否完成

✅ 完成。01-requirements.md 10 项验收对照：

| 验收 | 状态 | 证据 |
|---|---|---|
| A1: 不含 `_v2/` `_legacy/` | ✅ | 04 §1.1 |
| A2: 不含 `_v3/` 子目录 | ✅ | 04 §1.2 |
| A3: 全代码 grep V3 = 0（draw 自身） | ✅ | 04 §1.3 |
| A4: `/draw` 浏览器 200 + 完整 UI | ✅ | 04 §2.1 |
| A5: 旧 URL 硬 404 | ✅ | 04 §2.2（middleware 兜底） |
| A6: chat SSE 端到端（无 v） | ✅ | 04 §2.3（DEEPSEEK 真生成 6 节点 mermaid） |
| A7: user-guide 单引擎化 | ✅ | 04 §3 |
| A8: build + test + tsc 全绿 | ✅ | 04 §1.4 |
| A9: stack healthy | ✅ | 04 §2.7 |
| A10: 5 文档 + 5 commit + push | ✅ | §三、§任务收尾 |

### 验证证据

**症状级证据**：

- 浏览器 `/draw?engine=v2` HTTP 404（curl -I 头确认）—— 不只是 body 404，status code 也是 404
- chat SSE event 真序列回放（agent.thought / source.delta / source.final / done）
- pgvector 列宽 1024 + 12 行 embedding 数据完整（数据无任何损失）
- V5 cosine 真值 0.78-0.80 区间（不是 0 不是 1）

**链路级证据**：

```
浏览器输入 /draw
  ↓ middleware（无 ?engine= 通过）
  ↓ page.tsx (force-dynamic + searchParams 校验)
  ↓ DrawShell (client component)
  ↓ useEngine + useDrawProject + useLayoutPersistence
  ↓ TopToolbar + LeftPanel + CenterPanel + RightPanel
    ├─ ResizableShell (react-resizable-panels v4)
    ├─ Monaco + Canvas（6 引擎）
    └─ AIChat → useDrawAgentChat
       ↓ fetch POST /api/v1/draw-agent/chat { engine, message, source }（无 v）
       ↓ pkg/api/drawchat/handler.go ShouldBindJSON
       ↓ service.go provider.Complete(DEEPSEEK)
       ↓ SSE 4 类事件 → 前端 reader.read() → Monaco source delta
```

### 遗留问题

无阻塞性遗留。两类轻度遗留：

1. **部署 namespace 命名**（drawv3-smoke / drawv3-postgres / 镜像 tag :drawv3）保留 V3 字样，作为「部署 → 代码」解耦的合理留痕；未来 prod 上线时整体改名
2. **HTTP 404 实现细节**：用了 middleware 而非 page-level `notFound()`，未来 Next 修了 page-level status 行为可以反过来简化

### 上线建议 / 是否可发布

**可发布**：

- 5 个 commit 拆分语义清晰、独立可回滚
- 代码净减 41%、心智负担显著降低
- 端到端 smoke 全验通过
- `notFound()` middleware 兜底确保旧 URL 404 不是软 200

**上线步骤**：

1. PR `feat/draw-v3-agent-redesign` → main（合并的 3 task 共 18+ commit）
2. 上线后第一次访问 `/draw` 即新 UI；访问任何 `/draw?engine=...` 即 404（外部链接如果有指过来会断，按设计预期）
3. 不需要 schema migration（上一 task ensureVectorDim 已经把 schema 维度做对）

### 后续待办

- `not-found.tsx` 实验确认 Next 修了 status code 之后可以 revert middleware 这个 commit
- 部署 namespace 改名（drawv3 → draw）独立 task
- `codesets/.../_v2/` 模块同样的命名收敛（如果该模块也只剩一个版本）

---

## 三、命令与工具记录

见 `commands.md`。

## 四、关联

- 上游：`docs/change/202605172145-draw-v3-agent-redesign/`、`docs/change/202605172247-embedding-dim-configurable/`
- 关联记忆：[[project_draw_v2_status]]（需要更新：Draw 已折叠为单引擎，V2/V3 命名废止）
