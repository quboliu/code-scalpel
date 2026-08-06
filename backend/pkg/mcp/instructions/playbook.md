# Code Scalpel MCP · 工具使用 playbook

本 server 提供 20+ 代码知识图谱分析工具。**先看本段再选工具**。

## 1. Tool selection by intent

按你想做的事选工具：

### 1.1 找代码入口 / 路由
- 首选：`list_packages`（看项目顶层包结构）
- 已知包名后：`list_package_contents`
- 已知文件路径：`get_file_declarations`

### 1.2 找某函数 / 类型
- 关键词搜索：`search_entities`（支持模糊）
- 已知 entity_id（如 `func:github.com/foo/bar.MyFunc`）：`get_entity_detail`

### 1.3 调用关系
- 谁调用了 X：`get_callers`
- X 调用了谁：`get_callees`
- 从 A 到 B 的最短路径：`get_call_path`
- 哪些函数被频繁调用：`get_call_hotspots`

### 1.4 实现 / 接口关系
- 谁实现了 interface T：`get_implementations`
- 类型 T 实现了哪些 interface：`get_interfaces_of`

### 1.5 影响范围
- 修改 X 会影响哪些代码：`analyze_impact`

### 1.6 依赖关系
- 包的 imports：`get_imports`
- 传递依赖：`get_transitive_deps`
- 循环依赖：`detect_circular_deps`

### 1.7 数据流
- 字段访问点：`get_field_access`
- 写冲突：`detect_write_conflicts`

### 1.8 并发原语（Go only）
- goroutine 启动点：`get_goroutine_launches`

### 1.9 质量 / 健康
- 复杂度：`get_complexity_report`
- 死代码：`detect_dead_code`
- 耦合：`get_coupling_report`

### 1.10 自由查询（advanced）
- `execute_cypher`（read-only Cypher，仅在 1.1-1.9 无法表达时用）

## 2. Common chains（常见 chain 模式）

### 2.1 项目入门（onboarding）

```
list_packages
  → list_package_contents（选 1-3 个核心包）
    → get_entity_detail（top function/struct）
```

3 步建立项目顶层心智模型。

### 2.2 调用链分析（debug / 入口追踪）

```
search_entities(keyword="MyFunc")
  → get_callers（反向调用方）
  → get_call_path（从入口到目标的完整链）
```

### 2.3 接口实现追踪

```
search_entities(keyword="Logger")    # 找接口
  → get_implementations              # 谁实现了它
  → get_entity_detail（各实现）       # 看具体类型
```

### 2.4 变更影响评估

```
search_entities(keyword="UserService")
  → analyze_impact                   # 一次性看完
```

### 2.5 性能 / 健康审计

```
get_complexity_report
  → get_coupling_report
  → detect_dead_code
```

## 3. Anti-patterns（必避）

### 3.1 ❌ 反复 grep 源码 / 重复读文件

**问题**：图工具已经预解析所有静态结构。grep 是慢 + 不准。

**改用**：`search_entities` + `get_callers` 等图工具。

### 3.2 ❌ 循环调 `list_package_contents` 把所有包都列一遍

**问题**：浪费 token + 慢。

**改用**：`search_entities(keyword=..., kind=...)` 直接搜。

### 3.3 ❌ 盲信单层 `get_callers` 推论 transitive 影响

**问题**：`get_callers` 只回单层；transitive 要 `get_call_path` 或 `analyze_impact`。

### 3.4 ❌ 用 `execute_cypher` 跑应该用专用 tool 的查询

**问题**：`execute_cypher` 是 advanced；专用 tool 已封装语义 + 边界 case。

**改用**：先在 §1 找有没有专用 tool；专用 tool 不够再 escape 到 `execute_cypher`。

### 3.5 ❌ 拿到 entity 后忽略 provenance

**问题**：v1.1 P0.1 给每条边标了 `provenance` 字段（`static` / `heuristic_*`）。
解读结果时应区分"静态分析铁证"vs"启发式推断"。

## 4. 工具能力跨语言差异

并非所有 tool 对所有语言都有完整产出。**Go** 项目支持最完整（含 CFG / goroutine / channel）；**Java/Rust** 项目暂不产 CFG_* 边、并发原语等。详见仓库 `docs/adr/0003-vocabulary-coverage-matrix.md`。

工具返回空结果时优先检查：

1. 该语言 worker 是否支持此类型边（看 ADR-0003）
2. 项目是否完整分析过（看 `get_snapshot_info`）

## 5. 性能提示

- `list_packages` / `search_entities`：典型 < 50ms
- `get_callers` / `get_callees`：< 200ms
- `analyze_impact` / `get_call_path`：可能 > 1s（多跳查询）
- `execute_cypher`：因查询而异；服务端有 30s timeout

---

> 本 playbook 由 Code Scalpel v1.1 P1.1 引入。
