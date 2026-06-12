# 04 验证记录：Profile Card 与文轨合一

## 后端相关包测试

命令：

```bash
GOCACHE=/tmp/go-cache go test ./pkg/api/artifact ./internal/bootstrap ./pkg/api/space ./pkg/artifact ./pkg/agent ./pkg/lexicon
```

结果：通过。

覆盖点：

- rerun API service：owner 鉴权、in-flight 冲突、最新成功 code analysis job 版本选择。
- readme→profile 迁移：重复执行两次后历史值全部收敛到 profile，新值不重复改坏。
- space profile 读取：相关包编译通过，旧 profilecard 包删除后无悬空引用。
- artifact profile handler：项目画像 prompt 与证据包测试通过。

## 全量 Go build

命令：

```bash
GOCACHE=/tmp/go-cache go build ./...
```

结果：通过。

首次执行暴露 `pkg/api/router.go` 删除旧自动订阅后残留未使用 `uuid` import；已修正后重跑通过。

## 前端 build

命令：

```bash
cd web/app && npm run build
```

结果：通过。Next.js build 完成，只有既有 ESLint warnings（hooks dependency / img / aria 等），无本次新增阻断错误。

## 残留搜索

命令：

```bash
rg -n "profilecard|profile-card/regenerate|profile-card/cancel|project_profile_card|ArtifactTrackReadme|JobTypeArtifactReadme|project-readme|artifacts/.*/readme|artifact\.readme|项目导读" cmd internal pkg web/app/src docs/adr/0020-artifact-pipeline-and-lexicon.md -S
```

结果：

- 未发现旧 `/profile-card/regenerate` 或 `/cancel` 代码路由。
- 未发现 `ArtifactTrackReadme` / `JobTypeArtifactReadme` 类型残留。
- `artifact.readme` 仅存在于迁移代码与迁移单测中，用于识别历史数据。
- 作者 README / `source_readme` 术语册背景通道仍保留，属于允许范围。

## 未执行项

按用户纪律，本次未执行 `git commit`、`git push`、docker、compose、dev server、live 栈或线上症状级验证。
