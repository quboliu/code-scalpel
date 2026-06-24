# v1.4 #5: worker-joern 镜像瘦身 5.47GB → 目标 3GB-

> Joern v4 zip 解开 ~3GB，含 ~18 个 frontend（每语言一个 .jar）。
> code-scalpel 只用 **3 个**：rust2cpg / c2cpg（C+C++ 共用）/ pysrc2cpg。
> 删 unused frontend jars + 对应 cache 数据，目标镜像从 5.47GB → ≤ 3GB。

---

## 0. Why

`worker-joern` 是当前最大的 image，每次部署拉镜像耗时间。瘦身让 CI / 边缘部署
更顺。Joern 自己也支持选择性 frontend 删除。

5.47GB 拆分：
- eclipse-temurin:21-jre base ≈ 230MB
- Joern v4 全 frontends ≈ 3GB
- Go worker binary ≈ 50MB
- 系统 deps (rustc/cargo/python3/git/curl/unzip) ≈ 2GB

主要肥肉是 Joern 全 frontends（18 个）和 rustc/cargo（rust2cpg 需要 cargo
binary 在 PATH，但 rustup 完整版 ≈ 1.5GB）。

---

## 1. 目标

- Joern frontend 只保留：`rust2cpg`, `c2cpg.sh`, `pysrc2cpg`
- 删除：`javasrc2cpg`, `jssrc2cpg`, `gosrc2cpg`, `kotlinsrc2cpg`, `swiftsrc2cpg`,
  `csharpsrc2cpg`, `phpsrc2cpg`, `rubysrc2cpg`, `ghidra2cpg`（汇编 reverse-eng）
- 删除对应的 `lib/io.joern.*` jars

最终 image ≤ 3GB（基线 -45%）。

实测 4 个 fixture（tokio / redis / leveldb / fastapi）跑通不破。

---

## 2. 实施

修 `deployments/docker/worker-joern/Dockerfile`：

```dockerfile
# 现有 RUN curl + unzip joern-cli.zip 之后加：
RUN cd /opt/joern/joern-cli && \
    rm -f javasrc2cpg jssrc2cpg gosrc2cpg kotlinsrc2cpg \
          swiftsrc2cpg csharpsrc2cpg phpsrc2cpg rubysrc2cpg \
          ghidra2cpg jimple2cpg && \
    rm -rf javasrc2cpg.bat jssrc2cpg.bat ...   # batch files for Windows
    find lib -name 'io.joern.javasrc2cpg*' -delete && \
    find lib -name 'io.joern.jssrc2cpg*' -delete && \
    find lib -name 'io.joern.gosrc2cpg*' -delete && \
    find lib -name 'io.joern.kotlinsrc2cpg*' -delete && \
    find lib -name 'io.joern.swiftsrc2cpg*' -delete && \
    find lib -name 'io.joern.csharpsrc2cpg*' -delete && \
    find lib -name 'io.joern.phpsrc2cpg*' -delete && \
    find lib -name 'io.joern.rubysrc2cpg*' -delete && \
    find lib -name 'io.joern.ghidra2cpg*' -delete
```

**注意**：cpg-to-ir.sc 通过 `io.shiftleft.semanticcpg.language._` import，semanticcpg
共享 lib 不能删。仔细检查 cpg-to-ir.sc 用到的 namespace + 对应 jar。

`rustc/cargo` 体积大但 rust2cpg 必须；可考虑用 `rustup toolchain remove`
删除 std docs 等不必要的子组件，但风险较高，**先不做**。

---

## 3. 验证

1. `bash deployments/docker/worker-joern/build.sh` build 通过
2. `docker images code-scalpel-worker-joern:latest` size ≤ 3GB
3. 4 个 fixture 跑通：
   - tokio（rust2cpg）：≥ 10 类边
   - redis（c2cpg）：≥ 12 类边
   - leveldb（c2cpg）：≥ 12 类边
   - fastapi（pysrc2cpg）：≥ 9 类边

跑法：

```bash
cd deployments
docker compose up -d --force-recreate worker-rust-runtime worker-c-runtime worker-cpp-runtime worker-python-runtime
# re-queue 4 jobs in postgres / clean neo4j / wait completion
# 数据用 cmd/ir-inspect 或 Neo4j Cypher 验证
```

---

## 4. 关键约束

- **不能破 cpg-to-ir.sc 依赖的 semanticcpg.language API**
- **不动 Java / TS worker / Go worker**
- **commit 中文**
- **不要 git commit**

---

## 5. 参考资料

| 资料 | 路径 |
|---|---|
| 现 Dockerfile | `deployments/docker/worker-joern/Dockerfile` |
| build script | `deployments/docker/worker-joern/build.sh` |
| Joern install | `agentic/tasks/202605270615-w1-joern-benchmark/joern-install/joern-cli/` |
| cpg-to-ir.sc | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc` |

---

## 6. 完成后

写 01-05 + commands.md；不 git commit。
