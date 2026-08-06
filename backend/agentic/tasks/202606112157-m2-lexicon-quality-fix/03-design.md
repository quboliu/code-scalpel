# 方案设计

## 候选方案

### 方案 A：只改 Neo4j 查询

在 Cypher 中按 `qualified_name STARTS WITH modulePath` 过滤。

优点：源头减少返回量。缺点：需要 modulePath 输入；无法覆盖 fake graph、README 和已泄漏 path 的兜底规范化；对非 Go 项目或无 go.mod 项目不稳。

### 方案 B：Extractor 统一边界过滤和路径规范化

在 `pkg/lexicon` 增加项目边界模型：优先从 Space 的 go.mod 读取 module path；同时对候选 `file/scope_ref/evidence.file` 做沙箱路径剥离。对无 file 的 module/package 候选按 root module prefix 保留项目内包，过滤 stdlib/依赖。对有 file 的候选，只要路径可归一为项目相对路径则保留。

优点：覆盖所有 GraphReader 实现和测试 fake；路径规范化可复用；不用变更图谱 schema。缺点：依赖 DB 读取 go.mod，DB 不可用时只能靠 file fallback。

### 方案 C：只在 Store 落库前过滤

落库前检查 evidence 和 scope_ref。

优点：实现最小。缺点：LLM 仍处理大量污染候选，成本和输出质量无法控制，也不能满足“抽取阶段过滤”。

## 最终方案

采用方案 B，并增加 Normalizer/Store 双层质量 gate：

- `Extractor` 构建 `projectBoundary`：
  - 从 `project_space_items/project_space_revisions` 找 `go.mod` 内容并解析 `module <path>`。
  - 路径统一调用 `normalizeProjectPath`，识别 `/source/` 片段并剥离前缀，清理前导 `/`、`.`、反斜杠和行列后缀。
- 图谱候选过滤：
  - 对所有 candidate 规范化 `ScopeRef`、`Evidence.File`。
  - 对 module/package 且无项目文件证据的候选，必须 `qname/anchor/nodeID/scope_ref` 命中 root module path 才保留；`crypto/md5`、`context`、`crypto/internal/fips140/*` 会被丢弃。
  - 具有项目相对 file evidence 的候选保留，scope_ref 改为该文件目录。
- README 候选：
  - `DomainHint` 不再写 `readme`，改为可用领域默认值，例如 `project`。
  - README path 也走路径规范化。
- Normalizer 校验：
  - 为每个 bucket 建立候选证据锚点集合。
  - LLM 输出 term 必须有非空 evidence，且 evidence 的 `node_id/file/anchor/source` 至少一个可对应候选集；否则丢弃并计数。
  - 输出 `domain=readme` 时归一为候选的领域提示或 `project`，避免来源泄漏到 domain。
- Store 兜底：
  - `UpsertTerms` 跳过 evidence 为空的 term，防止其他调用绕过 Normalizer。
- Meta：
  - `BuildResult` 增加 `DroppedTermCount` 与按原因的 `DroppedTermReasons`。
  - `artifact.LexiconBuildResult` 和 `LexiconHandler` 透传到 `artifact_meta.lexicon_quality`。

## 实施切片

1. 增加路径/边界/候选校验 helper 和单元测试。
2. 修改 extractor 使用 helper 过滤图谱候选、规范化 README 候选。
3. 修改 normalizer prompt 和输出校验，返回拒收统计。
4. 修改 store 兜底和 artifact meta 透传。
5. 运行针对性测试、全量 build/test，写 `/tmp/m2-fix3-report.md`。

## 接口与数据结构变更

- Go 内部结构 `BuildResult`、`LexiconBuildResult` 增加拒收统计字段；不改 HTTP DTO 或数据库 schema。
- `artifact_meta` JSON 增加 `lexicon_quality.dropped_term_count` 与 `lexicon_quality.dropped_term_reasons`。

## 兼容性

- 外部 API 不破坏；旧消费者忽略新增 meta 字段。
- 无 go.mod 项目仍可依赖 file evidence 保留项目内候选。

## 回滚

- 回滚 `pkg/lexicon` helper/filter/normalizer/store 改动和 meta 字段透传即可恢复旧行为；数据库无需迁移回滚。

## 验证方案

- 新增单测覆盖：
  - stdlib/依赖候选过滤，项目 module 前缀候选保留。
  - `/tmp/job-.../source/pkg/agent` 规范化为 `pkg/agent`。
  - 无 evidence 或无候选锚点的归一词条拒收并计数。
- 跑 `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/lexicon/...`。
- 跑 `GOCACHE=/tmp/code-scalpel-go-cache go build ./...`。
- 跑 `GOCACHE=/tmp/code-scalpel-go-cache go test ./...`。
