# 01 需求分析 — v1.4 #3 Framework-aware route synthesizer

## 文档信息

- Task ID: 202605280225-v14-3-route-synthesizer
- 日期: 2026-05-28
- 负责人: Claude（分析阶段）
- 依赖: #2 cpg-to-ir.sc 扩边基础设施（已 land，commit e74c0e4）

## 1. 背景

学 CodeGraph 的框架路由识别能力：检出 Web 框架的路由声明（Spring
`@RequestMapping`/`@GetMapping`、Django `urls.py`、FastAPI `@app.get`、Express
`app.get`、NestJS `@Controller`），提取 URL，emit 一条边把「路由 URL」连到
「handler 方法」，让图谱能回答「这个 endpoint 由哪个函数处理」。

## 2. 目标

- 框架路由声明 → 在知识图谱里生成可见的 route→handler 关系边（proto 既有
  `REFERENCES`，或评估是否需新 enum）。
- 至少覆盖一种语言/框架并用**真实样例**验证（非模拟）。

## 3. 非目标

- 不做运行时路由追踪 / 动态路由。
- 不做跨服务调用链（service mesh）。
- 首期不强求 5 框架全覆盖（见现状分析的样例约束）。

## 4. 关键约束（现状调研得出，决定可行范围）

**只有有真实路由的样例才能做真实验证。** 当前 7 个默认 seed 样例实测：

| 样例 | 语言 | 是否含路由 | 说明 |
| --- | --- | --- | --- |
| spring-core 6.2.0 | java | **否** | seed 的是 spring-core（核心工具库，非 spring-web），0 个 `@*Mapping` |
| fastapi 0.115.14 | python | 部分 | 框架源码本身，`@app.*`/`@router.*` 主要在 docs_src / tests 示例里 |
| prometheus 3.11.3 | go | 是 | 101 处 HTTP handler 注册（go 原生 mux / gorilla） |
| tokio / mini-redis | rust | 否 | 异步运行时 / 缓存，无 Web 路由 |
| leveldb | cpp | 否 | KV 存储库 |
| zod | ts | 否 | 校验库，无路由 |

**可用于验证的真实素材**：

- `internal/bootstrap/assets/spring-petclinic-main.zip`（已在仓库，47 java 文件，
  含 `@GetMapping`/`@PostMapping` 控制器）—— 经典 Spring MVC demo，是 Java 路由
  合成的理想真实目标，但**当前未被 seed**（seed_java_codeset.go embed 的是
  spring-core）。
- fastapi 框架源码里的 `docs_src` 示例含大量 `@app.get` 等。

## 5. 影响范围（跨多分析器）

路由合成必须在各语言的 analyzer / IR 转换里做，跨 4 个 worker：

- Python（FastAPI/Django）：`cpg-to-ir.sc`（worker-joern）
- Java（Spring）：`agentic/.../JavaWorkerMain.java`（worker-java-soot，从 bytecode
  读注解）
- TS（Express/NestJS）：worker-ts（TS Compiler API）
- Go（net/http、gin）：Go worker（go/types）

## 6. 风险

- 跨 4 个分析器的大改动，单次做完风险高、验证面广。
- proto 是否需要新 edge enum（如 `ROUTES_TO` / `HANDLES`）需先定，避免硬塞
  `REFERENCES` 造成语义模糊。
- 部分框架（Django urls.py、Express 链式 `app.get`）是动态注册，静态识别有
  天然上限。

## 7. 验收（待设计阶段细化）

挑一个有真实路由的样例（首选 Java petclinic 或 Python fastapi docs_src），
分析后图谱里能查到 route→handler 边，前端图谱可见，真实数据验证。
