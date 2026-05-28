# v1.4 #3: Framework-aware route synthesizer（Phase 1：Python FastAPI）

> 完整需求与跨语言 scoping 见同目录 01-requirements.md。本 brief 是 Claude 定的
> **Phase 1 范围**：先做 Python FastAPI 路由合成，架构留好扩展点给 Spring/Express。

---

## 0. 为什么先做 FastAPI

01 现状调研结论：7 个默认样例里能做真实路由验证的，FastAPI 源码（含 docs_src
的 `@app.get` 等）是最干净的——pysrc2cpg 源码级分析、不需编译、直接接 #2 刚扩
好的 `cpg-to-ir.sc`。Java petclinic 需先编译成 .class（受 v1.3.1 .class 树约束），
留 Phase 2。

---

## 1. 目标

`cpg-to-ir.sc` 识别 Python FastAPI 路由装饰器，emit 一条 route→handler 边：

- 检出 `@app.get("/x")` / `@app.post(...)` / `@router.get(...)` 等装饰器（HTTP
  方法：get/post/put/delete/patch/options/head；对象名 app/router 或任意
  `*.get(...)` 装饰器调用）。
- 从装饰器第一个字符串实参提取 URL（如 `/items/{id}`）。
- 找到被装饰的函数（装饰器挂的那个 FUNCTION/METHOD 节点）。
- emit 边连「URL」到「handler 函数」。

## 2. 边类型决策（先定再写）

proto `analysis.proto` 现有 enum 里**没有**专门的 route 边。两个选项：

- **A（推荐）**：复用 `REFERENCES`，并在 edge properties 里打
  `route_method=GET`、`route_path=/items/{id}`、`cpg_inferred=fastapi.route`，
  source 用一个表示 endpoint 的节点（可用 handler 函数本身或新建 route 节点）。
  不动 proto，最小侵入。
- B：proto 加新 enum（如 `HANDLES_ROUTE`）。改动大，跨 Go/前端，先不做。

先按 A 做。如果 A 语义实在表达不了再回来评估 B（在 03-design 里写明理由）。

具体落地：给 handler 函数节点补 route 元信息 + 一条从 handler 所在 File（或
module 节点）到 handler 的 `REFERENCES` 边并带 route_* properties，让图谱能
按 route_path 查到 handler。最终形态你在 03-design 里定，但**必须真实验证**能
查到 route→handler 关系。

## 3. 实施

- 改 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`：
  - 在现有遍历里，对 CALL / DECORATOR 相关节点（pysrc2cpg 把装饰器表示为对
    handler 的 call / `@` 节点，**你要先用本地 joern 实际 dump 一个 FastAPI CPG
    看 pysrc2cpg 到底怎么表示装饰器**，别猜）识别路由模式。
  - 复用 #2 已加的 `callOperationNames` / `shortName` / `normalizedSymbol` 等
    helper。
  - 保留 dedup、`Mapping.edgeAllowed` 约束（A 方案下 REFERENCES 已 allowed，注意
    source/target nodeType 要落在 allow 规则内，必要时小心扩 `edgeAllowed`）。
- 不动 Go shim / Dockerfile / proto / 其它语言。

## 4. 验证（必须真实，禁止模拟）

- 用**真实 FastAPI 源码**：从 `https://github.com/fastapi/fastapi` 的 `docs_src`
  取几个含 `@app.get` 的真实示例目录（或本地已 seed 的 fastapi 样例源码），放到
  一个 fixture 目录。
- 本地 joern（**不是 docker**）：
  ```
  agentic/tasks/202605270615-w1-joern-benchmark/joern-install/joern-cli/pysrc2cpg <fixture> --output /tmp/fa-cpg.bin
  agentic/tasks/202605270615-w1-joern-benchmark/joern-install/joern-cli/joern --script <你改的 cpg-to-ir.sc> --param cpgPath=/tmp/fa-cpg.bin --param outPath=/tmp/fa-ir.bin --param language=python
  ```
  source `agentic/tasks/202605270615-w1-joern-benchmark/metrics/install.env` 拿
  JAVA_HOME / JOERN_DIR。
- 用 benchmark 里的 Go verify 思路（`cpg-to-ir-test.sh` 里内嵌的 verify.go）
  proto.Unmarshal 出 IR，确认：
  - 真实出现了带 `route_path` / `route_method` properties 的边；
  - 这些边的 target 是真实的 handler 函数节点（按 fixture 里实际的 `@app.get`
    路由数量核对，不能凭空多造或漏）。
- 把真实 edge dump（route_path → handler 名）贴进 04-verification.md。

## 5. 关键约束

- **绝不 `docker compose up/down/recreate` live stack**（固定 container_name +
  相对 .data bind mount，从 worktree 跑会 wipe 主 DB，2026-05-28 出过事故）。本
  任务**完全不需要 docker**，只用本地 joern 二进制验证。
- **commit 正文中文**（type(scope): 前缀英文，技术名词不硬翻译）。
- **不要 git commit**（Claude 来 cp 落 main + 重建 worker-joern 镜像 + 部署级验证）。
- 走完整 5 文档（01 已有 Claude 写的，你补 02-05 + commands.md）。

## 6. 参考

| 资料 | 路径 |
|---|---|
| 现 cpg-to-ir.sc（含 #2 扩边） | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` |
| 本地 joern + install.env | `agentic/tasks/202605270615-w1-joern-benchmark/joern-install/` `metrics/install.env` |
| verify 思路 | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir-test.sh` |
| proto edge enum | `proto/ir/v1/analysis.proto` |
| 需求与 scoping | `agentic/tasks/202605280225-v14-3-route-synthesizer/01-requirements.md` |
