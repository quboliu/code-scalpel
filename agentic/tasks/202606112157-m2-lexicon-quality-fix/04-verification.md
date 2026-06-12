# 验证记录

## 已执行验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| gofmt | `gofmt -w ...` | 通过 |
| lexicon 定向测试 | `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon/...` | 第一次失败，原因是旧截断拆桶测试的 fake LLM 响应未匹配排序后二分 bucket，新证据锚点校验正确拒收 2 条；修正测试 fixture 后通过 |
| 全量构建 | `GOCACHE=/tmp/code-scalpel-go-cache go build ./...` | 通过 |
| 全量测试 | `GOCACHE=/tmp/code-scalpel-go-cache go test ./...` | 通过 |

## 单测覆盖

- `TestExtractorFiltersStdlibAndNormalizesSandboxPaths` 覆盖：
  - 有 go.mod root module 时，`crypto/md5` 标准库 package 候选被过滤。
  - 项目 root module 前缀候选被保留。
  - `/tmp/job-.../source/pkg/agent/engine.go:12:3` 规范化为 `pkg/agent/engine.go`，`scope_ref` 规范化为 `pkg/agent`。
- `TestNormalizerRejectsTermsWithoutCandidateEvidence` 覆盖：
  - LLM 输出无 evidence 的词条被拒收并计入 `empty_evidence`。
  - evidence 指向候选外目录 `cmd/scalpel` 的词条被拒收并计入 `unanchored_evidence`。
  - `domain=readme` 被归一为候选 `DomainHint` 的领域值。
- `TestStoreUpsertTermsRejectsEmptyEvidence` 覆盖：
  - 绕过 Normalizer 直接落库的无 evidence 词条也被 Store 拒收。

## 未执行项

- 未跑 git 命令，符合用户要求。
- 未跑 docker 命令，符合用户要求。
- 未重跑 dogfooding live 1331 条全流程；本次仅基于代码路径、单测和全量 Go build/test 验证修复。
