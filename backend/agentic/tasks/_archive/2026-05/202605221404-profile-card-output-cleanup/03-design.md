# 方案设计

## 文档信息

- Task ID: `202605221404-profile-card-output-cleanup`
- 日期: 2026-05-22

## 候选方案对比

| 方案 | 内容 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A. 只改提示词 | 在 `project_profile_card` prompt 中禁止前缀 | 改动小 | 不能保证 LLM 始终遵守，已有坏内容不受影响 | 不采用 |
| B. 只做后处理 | 落库前删除前缀和代码围栏 | 有代码级兜底 | 新输出仍可能频繁产生噪声，浪费生成质量 | 不单独采用 |
| C. 提示词 + Profile Card 专用后处理 + 当前数据清理 | 同时约束生成、兜底清洗，并修正现有文件 | 最稳健，影响范围可控 | 改动略多，需要测试 | 采用 |
| D. 输出语言注入 + 持久化前校验 | 把 `output_language` 注入 synthesis system prompt，并拒绝明显语言错误的英文文档 | 能解决英文版中文正文问题，防止坏文档落库 | 需要定义保守语言检测阈值 | 合并进 C |

## 最终方案

采用方案 C：

1. 强化内置 `project_profile_card` skill prompt。
2. 修改通用 synthesizer，使 `SynthesizeOptions.OutputLanguage` 能决定最终 system prompt 的语言要求；默认仍为中文，保持旧调用兼容。
3. Profile Card strategy 调用 synthesis 时传入 `vars["output_language"]`。
4. 在 Profile Card synthesis 后、持久化和 `SetSuccess` 前调用专用清洗函数。
5. 清洗后执行标准文档校验：必须以 Markdown 标题开头、不得残留对话式前缀、英文版不得明显包含中文正文。
6. 如果第一次结果校验失败，则带着失败原因重试一次更强的 synthesis prompt；第二次仍失败则标记任务失败，不写入 Space。
7. 清洗和校验函数只对 Profile Card 生效，不改变其他报告生成 skill 的持久化行为。
8. 部署后重新触发目标项目的 Profile Card 生成，让中英文文件都产生新版本。

## 清洗规则

1. 去除 UTF-8 BOM 和首尾空白。
2. 如果全文被 Markdown 代码围栏包裹，则去掉外层围栏。
3. 删除正文第一个 Markdown 标题之前的对话式前缀和分隔线。
4. 识别常见中文前缀：
   - “好的...”
   - “遵照您的指示...”
   - “以下是...”
   - “根据提供的分析数据...”
   - “这是根据您提供的分析数据...”
5. 识别常见英文前缀：
   - “Sure...”
   - “Here is...”
   - “Below is...”
   - “Based on the provided...”
6. 如果没有发现 Markdown 标题，则只删除明确命中的单行前缀，不做大段截断。

## 标准文档门禁

1. 清洗后的第一条非空行必须是 Markdown 标题。
2. 清洗后的前 800 个字符内不得残留“好的”“以下是”“遵照您的指示”“Here is”“Sure”等包装语。
3. `output_language=en` 时，对去掉代码围栏和 inline code 后的正文做 CJK/Latin 粗略比例检测；若中文字符达到一定数量且明显超过英文正文比例，则判定为中文正文，不允许写入 `profile-card.en.md`。
4. 校验失败先重试一次更强提示词，仍失败则让 Profile Card job 失败并暴露错误，宁可不更新，也不把错误语言或非标准文档写入 Space。

## 变更点清单

- `internal/bootstrap/seed_skills.go`
  - 在 Profile Card prompt 中明确“仅输出最终 Markdown 正文”。
  - 禁止“好的”“以下是”“遵照您的指示”等前缀。
  - 明确中文输出写 `profile-card.md`，英文输出写 `profile-card.en.md`，不要混用语言。
- `pkg/agent/space_profile.go`
  - 新增 Profile Card Markdown 清洗函数。
  - 新增 Profile Card 标准文档校验和重试 prompt 构造。
  - `persistProjectProfileCard` 继续作为持久化入口，但接收已清洗且已校验内容。
- `pkg/agent/synthesizer.go`
  - `SynthesizeOptions` 增加 `OutputLanguage`。
  - system prompt 的语言要求从硬编码中文改为由 `OutputLanguage` 决定，默认中文。
- `pkg/agent/engine.go`
  - 在 `project_profile_card` 分支中，synthesis 后立即清洗 `report`，然后再持久化和 `SetSuccess`。
  - 传入输出语言；若 Profile Card 校验失败则重试一次，仍失败则终止本次生成。
- `pkg/agent/*_test.go`
  - 增加清洗、语言注入和英文版中文正文拒绝的回归测试。

## 接口、数据结构与配置变更

- 不新增或修改公共 API。
- 不修改数据库 schema。
- 不新增环境变量或部署配置。
- 会更新系统内置 skill 的 seed prompt；服务重启后 bootstrap 会同步数据库中的系统 skill prompt。

## 兼容性影响

- 其他 skill 不受影响。
- Profile Card 的正文内容会被规范化为 Markdown 正文；开头的非正文前缀会消失。
- 英文 Profile Card 如果仍由模型输出中文，会失败而不是保存；这可能让个别生成任务从“错误成功”变为“显式失败”，但这是更安全的行为。
- 已有历史 revision 不批量迁移，只重新生成当前目标项目的 current revision，避免大范围数据改写。

## 回滚方案

1. 回滚本次代码 commit。
2. 重新部署 server。
3. 如需恢复目标项目旧内容，可从 `project_space_revisions` 的前一版本或提交前备份恢复。

## 验证方案

1. 新增单元测试覆盖中文前缀、英文前缀、代码围栏和合法标题。
2. 新增单元测试覆盖 synthesis 的英文语言要求注入。
3. 执行 `go test ./pkg/agent ./internal/bootstrap`。
4. 重新构建并部署 Docker server。
5. 重新触发目标项目中英文 Profile Card 生成。
6. 查询目标项目 `profile-card.md` 和 `profile-card.en.md` 当前内容，确认不再包含对话式前缀，且英文版为英文正文。
7. 使用 HTTP/API 或数据库验证页面数据源已经清理。
