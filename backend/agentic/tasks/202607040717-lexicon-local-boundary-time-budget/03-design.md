# 设计方案

## 最终方案

1. 在 Neo4j graph reader 层建立项目本地源码边界：
   - 读取候选时使用 `coalesce(n.file, n.path)` 作为本地证据路径。
   - 只保留非空、项目相对、非 Go module cache / GOROOT / tmp / home 的路径。
   - `CountProjectNodes` 改为统计本地源码节点，避免外部依赖导致错误 fail-closed。

2. 项目拓扑只读本地源码：
   - 包拓扑只由本地 `file/path` 归纳。
   - 包依赖边要求两端都有本地路径。
   - 不再从外部 `qualified_name/name` 兜底推导项目 scope。

3. LLM 归一化变为有硬预算的增强：
   - 每次 Normalize 调用设置最大 LLM bucket 数。
   - 超出预算的 bucket 直接确定性回退，并记录 `llm_bucket_budget_exhausted`。
   - 保留已有策略：provider 不可用、parse 问题、单 bucket timeout 可确定性回退；真实 provider 错误不吞。

4. 增加可观测性：
   - 在 lexicon Engine 阶段记录候选数量、bucket 数、fallback 数、耗时。
   - 日志为正式诊断日志，不使用临时 `[DEBUG-*]`。

## 兼容性

- 对用户可见结果：lexicon/profile 更稳定；术语候选更贴近项目源码。
- 对深度分析：外部依赖信息不在基础 lexicon 中扩散，后续可在 deep fidelity 阶段独立增强。

## 验证

- 单测：候选过滤、拓扑过滤、LLM bucket budget。
- 集成：重新构建部署后，清库跑 146 仓库验证。
