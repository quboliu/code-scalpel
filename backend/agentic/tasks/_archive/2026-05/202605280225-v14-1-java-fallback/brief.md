# v1.4 #1: Java 残缺源码 fallback (JDT SourcePath + jdt.ls)

> 当前 JavaWorkerMain 只支持 4 条 inputLocation 路径（bareJar / bytecodeRoot / OTF / fallback）。
> 用户上传"未 build 的 Maven 项目"或"裸 .java 源码"时，OTF 编译撞 classpath 缺失 → 0 边失败。
> v1.4 #1 补**容忍模式**：JDT SourcePath（吃 Eclipse JDT batch compiler）+ jdt.ls LSP 兜底链。

---

## 0. Why

memory `v1_3_java_source_known_issue.md` 已记录此 limitation。v1.3.1 release 已 land，
用户上传 spring-core 源码会撞 javapoet 等三方 lib 缺失，OTF 编译挂。

实际场景：
- 用户上传 Maven 项目源码 zip，没跑 `mvn compile`
- 用户上传 `.java` 文件片段（学习 / 探索代码）
- CI 环境上传未 build 的 git checkout

这些都应该出图（哪怕质量降级），不该 0 边。

---

## 1. 目标

让 `JavaWorkerMain.inputLocation()` 失败时**自动 fallback**，不要硬挂。完整兜底链：

```
1. 单 JAR / bytecode root → ArchiveBased / PathBased  ✓ 14 类边（最稳）
2. SootUp JavaSourcePathAnalysisInputLocation         ✓ 容忍 batch JDT，~10 类边（NEW）
3. OTFCompileAnalysisInputLocation                     ⚠ 严格 javac，classpath 全需 ✓
4. jdt.ls LSP analyzer                                  ⚠ 现有 fallback，~6 类边（NEW link）
5. treesitter                                          ⚠ 兜底骨架 2 类边
```

**硬目标**：用户上传**仅** `src/main/java/Foo.java` + `Foo` 引用未知 `Bar` 类的场景，
输出 ≥ 5 类边（CONTAINS / DEFINES / CALLS 哪怕 callee 是 phantom / EXTENDS / IMPLEMENTS）。

---

## 2. 实施

### A. JavaWorkerMain 加 JavaSourcePathAnalysisInputLocation

SootUp v2 有 `sootup.java.sourcecode.frontend.JavaSourcePathAnalysisInputLocation`
（用 Eclipse JDT batch compiler，遇 unresolved symbol 用 phantom class 占位继续）。

```java
private static AnalysisInputLocation inputLocation(Path input) throws IOException {
    if (Files.isRegularFile(input) && isArchive(input)) {
        return new ArchiveBasedAnalysisInputLocation(input, SourceType.Application);
    }
    if (Files.isDirectory(input)) {
        Optional<Path> bareJar = findBareJar(input);
        if (bareJar.isPresent()) {
            return new ArchiveBasedAnalysisInputLocation(bareJar.get(), SourceType.Application);
        }
        Optional<Path> bytecodeRoot = findBytecodeRoot(input);
        if (bytecodeRoot.isPresent()) {
            return PathBasedAnalysisInputLocation.create(bytecodeRoot.get(), SourceType.Application);
        }
        // NEW：先试 JDT SourcePath（容忍 unresolved），再 fallback OTF
        List<Path> sourceRoots = javaSourceRoots(input);
        if (!sourceRoots.isEmpty()) {
            return new JavaSourcePathAnalysisInputLocation(sourceRoots.get(0));
        }
        List<Path> javaFiles = javaFiles(input);
        if (!javaFiles.isEmpty()) {
            return new OTFCompileAnalysisInputLocation(javaFiles);
        }
    }
    return PathBasedAnalysisInputLocation.create(input, SourceType.Application);
}
```

`javaSourceRoots` 找标准 `src/main/java` / `src/java` / 任何含 `.java` 的根目录。

### B. Go shim router 加 fallback chain

`pkg/analyzer/javasoot/analyzer.go` 当前直接 fork 子进程 + 失败抛错。
改成：

```go
func (a *SootupAnalyzer) Analyze(ctx context.Context, rootDir string) (*irv1.AnalysisResult, error) {
    result, err := a.runSootup(ctx, rootDir)
    if err == nil && hasEnoughEdges(result) {  // ≥ 3 edge types
        return result, nil
    }
    // SootUp 失败 → fallback 到 jdt.ls
    jdtAnalyzer, _ := analyzer.DefaultRegistry.Get("java-jdt")
    if jdtAnalyzer != nil {
        if jdtResult, jdtErr := jdtAnalyzer.Analyze(ctx, rootDir); jdtErr == nil {
            return jdtResult, nil
        }
    }
    // 最差还是返回 SootUp 的部分结果
    return result, err
}
```

`hasEnoughEdges` 检查 edge_types_by_type 非空（防 0 边伪 success）。

### C. 验证 fixture

`agentic/tasks/202605280225-v14-1-java-fallback/test-fixtures/partial-source/`：

```
Foo.java
  import unknown.Bar;
  public class Foo extends Bar {
    public void doStuff() { new Bar().method(); }
  }
```

无 pom.xml，无 build classpath。预期：

- OTF 单独跑：失败（`Bar` 不解析）
- JDT SourcePath：~5 类边 (CONTAINS + DEFINES + EXTENDS + CALLS + ACCEPTS)
- 整体 fallback chain：≥ 5 类边

---

## 3. 关键约束

- **不破现有 v1.3.1 测试**：spring-core JAR 走 ArchiveBased 路径不能 regress（14 类边 / 0 ADR violations）
- **JavaSourcePathAnalysisInputLocation 在 SootUp v2.0.0 里**：依赖 `sootup.java.sourcecode` 子模块，pom.xml 可能要加
- **不动 cpg-to-ir.sc / 其它语言**
- **commit message 中文**
- **文档新加坡中文**
- **不要 git commit**（Claude 端 cp 落 main + commit）

---

## 4. 验证标准

1. mvn build 通过
2. spring-core JAR 实测同前（14 类边，规模 ~373K 节点 / 591K 边）
3. test-fixtures/partial-source/ 实测：≥ 5 类边（必含 CONTAINS / DEFINES）
4. `go test ./pkg/analyzer/javasoot/...` 全过
5. Go shim integration test 通过

---

## 5. 参考资料

| 资料 | 路径 |
|---|---|
| 现 JavaWorkerMain | `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/src/main/java/io/codescalpel/poc/sootup/JavaWorkerMain.java` |
| 现 javasoot shim | `pkg/analyzer/javasoot/analyzer.go` |
| 现 jdt.ls analyzer | `pkg/analyzer/javajdt/` |
| 现 router | `pkg/analyzer/router.go` |
| SootUp v2 docs | https://soot-oss.github.io/SootUp/v2_0_0/ |
| known issue memory | memory/v1_3_java_source_known_issue.md |

---

## 6. 完成后

1. 写 01-05 + commands.md 到 `agentic/tasks/202605280225-v14-1-java-fallback/`
2. **不要 git commit**（Claude 端 cp 落 main + commit）
3. test fixture 留在 task dir，方便复测
