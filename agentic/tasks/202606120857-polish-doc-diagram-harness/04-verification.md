# 验证记录

## 静态验证

- 已执行 `gofmt` 覆盖本次 Go 改动文件。
- 已用 `rg` 核对核心接口与装配点：`ProjectEvidence`、`ArtifactParadigm`、`LoadProjectEvidence`、`WithProjectEvidence`、`artifactParadigmLoader`、`buildReadmePrompt`、`buildDiagramPrompt`。

## 单测

命令：

```bash
GOCACHE=/tmp/go-build-cache go test ./pkg/artifact/...
```

结果：通过。

补充说明：第一次直接运行 `go test ./pkg/artifact/...` 失败，原因是沙箱中默认 Go build cache 位于只读 `/home/quboliu/.cache/go-build`。改用 `/tmp/go-build-cache` 后通过；这是权限环境修正，不改变测试范围。

## 构建

命令：

```bash
GOCACHE=/tmp/go-build-cache go build ./...
```

结果：通过。

## 覆盖点

- README prompt 包含确定性图谱证据、`ListPackages` 包拓扑、包关系和内置默认写作范式。
- README 在零图谱证据时 fail-closed，且不会调用 LLM provider。
- Diagram prompt 包含确定性图谱证据、跨包调用和指定图范式正文。
- Diagram 产物仍保留 DiagramSet + `.mmd` Space 文件双形态登记。

## 未执行项

- 按用户纪律，不跑 Docker / compose。
- 按用户纪律，不连接 live 栈。
- 按用户纪律，不跑 `git`。
