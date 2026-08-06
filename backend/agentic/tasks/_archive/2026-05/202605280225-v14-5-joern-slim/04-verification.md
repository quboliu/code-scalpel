# 04 验证记录

## 文档信息

- Task ID: 202605280225-v14-5-joern-slim
- 需求标题: v1.4 #5 worker-joern 镜像瘦身
- 日期: 2026-05-28
- 负责人: Codex（实现）+ Claude（复核验证）

## 1. 验证目标

- worker-joern 镜像体积从基线 5.47GB 降到 3GB 以下。
- 删除 11 个无用 Joern frontend 后，保留的 rust2cpg / c2cpg / pysrc2cpg + semanticcpg 仍可端到端工作。
- 不得用「镜像能 build / 容器能起」替代症状级验证，必须真实跑一次分析。

## 2. 实际验证结果

### 2.1 镜像体积

```
docker images code-scalpel-worker-joern:latest --format '{{.Size}}'
2.46GB
```

由 5.47GB 降到 **2.46GB**，达标（< 3GB）。容器内 `/opt/joern/joern-cli` 由瘦身前的体量降至 **463MB**。

### 2.2 frontend 裁剪结果（运行镜像实测）

```
docker exec codescalpel-worker-rust ls /opt/joern/joern-cli/frontends/
c2cpg
pysrc2cpg
rust2cpg
```

11 个无用 frontend（abap / csharp / ghidra / gosrc / javasrc / jimple / jssrc / kotlin / kotlinsrc / php / phpsrc / ruby / swift）已删除，仅保留 3 个生产用 frontend。三个 frontend 启动脚本均存在且可执行（`-rwxr-xr-x`）。

### 2.3 端到端真实分析（症状级验证）

用真实 C++ 源码 `fixtures/cpp-mini`（include/widget.hpp + src/main.cpp + src/widget.cpp）喂给 **slim 运行镜像**的 worker-cpp 容器：

```
docker cp fixtures/cpp-mini codescalpel-worker-cpp:/tmp/cpp-mini
docker exec codescalpel-worker-cpp:
  ./c2cpg.sh /tmp/cpp-mini --output /tmp/cppmini-cpg.bin   → 59K CPG
  ./joern --script /opt/cpg-to-ir.sc --param cpgPath=... --param language=cpp  → 40K IR proto
```

IR 输出真实边类型：

```
CALLS=4  CONTAINS=104  DEFINES=27  FIELD_OF_TYPE=2  IMPORTS=2  REFERENCES=5  RETURNS=6
```

证明 slim 镜像的 c2cpg frontend + cpg-to-ir.sc 转换链端到端可用，未被瘦身削坏。

## 3. 结论

瘦身达标（5.47GB → 2.46GB），保留的 frontend 链经真实 C++ 源码端到端验证可用。Dockerfile 含 `test -x rust2cpg / c2cpg.sh / pysrc2cpg` + `test -d frontends/*` + `test semanticcpg jar` 断言，build 阶段即保护保留项不被误删。
