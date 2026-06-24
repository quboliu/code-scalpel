# codex 讨论结论留档（gpt-5.5 xhigh，议题 A schema / 议题 B 蒸馏 UX）

> 由 Claude（组长）批判性 review 后，结论并入 03-design.md 与 ADR 0009。原始 reasoning 日志已弃。

**议题 A 结论**

推荐：`DocumentTemplateVersion` 新增 `schema_version` + `paradigm_json`，不要把几轴拆成独立列。模板范式还在演进期，拆列会把每次认知调整都变成 DB migration；但 `paradigm_json` 不能当无约束 blob，必须有后端/前端 typed struct + JSON schema 校验。

v1 建议形状：

```json
{
  "guidance": "总纲，自由文",
  "structure_paradigm": {
    "summary": "",
    "progression": [],
    "section_roles": [{"title": "", "purpose": "", "must_include": [], "avoid": []}]
  },
  "format_rules": {
    "summary": "",
    "tone": [],
    "heading_style": "",
    "paragraph_style": "",
    "lists_tables": "",
    "must": [],
    "avoid": []
  },
  "reasoning_pattern": {
    "summary": "",
    "claim_flow": [],
    "evidence_policy": [],
    "tradeoff_style": "",
    "counterargument_handling": ""
  },
  "outline": {
    "enabled": false,
    "sections": [{"level": 2, "title": "", "purpose": "", "required": true}]
  },
  "agent_meta": {
    "meta_version": 1,
    "summary": "",
    "applicability": {"use_when": [], "avoid_when": []},
    "priority": ["reasoning_pattern", "structure_paradigm", "format_rules", "outline"],
    "constraints": {"must": [], "should": [], "avoid": []},
    "moves": [{"id": "", "goal": "", "inputs": [], "outputs": []}],
    "outline_policy": {"mode": "optional", "flexibility": "adapt"},
    "style_profile": {"tone": [], "format": [], "evidence": []},
    "review_checklist": []
  }
}
```

`agent_meta` 的原则：短、结构化、稳定 key、数组有序；不要塞整段 prompt，也不要放 Markdown 长文。人类可读的丰富解释留在四个范式字段里，其他 agent 只读 `agent_meta` 和必要的 `outline`。

schema 演进：`version_no` 是内容版本，用户改写范式时递增；`schema_version` 是存储/解释协议版本，v1/v2 由读取器按版本解析。建议保留 `schema_version=0` 作为 legacy markdown-template 兼容哨兵；读取时统一归一化成最新 `NormalizedParadigm`。后续先做加法式演进，删除/重命名字段只通过新 `schema_version` 和 adapter，不要求老数据立即重写。

字段复用：保留 `DocumentTemplate` 的 `name/description/category/tags/visibility/default_version_id`。`DocumentTemplateVersion.version_no/status/created_by` 继续用。新增 `schema_version`、`paradigm_json`。`sample_context` 可转为来源与蒸馏 provenance：源 Document、Revision、抽取快照 hash、模型与时间。`body_markdown` v1 不删，但降级为 legacy projection/fallback，不再是真源；`diagram_slots` 标记废弃，默认 `[]`，图集走独立 Context attachment。

最大风险：JSONB 容易变成“没人敢解析的 blob”。必须把校验、归一化、默认值、未知字段保留做成明确契约。另一个现实风险是现有生成链路仍把 `body_markdown` 当输出骨架，切换前要避免把“写作方法论说明”直接渲染进正文。

**议题 B 结论**

推荐演进路径：先做设计 1，但改成安全语义；设计 2 以后只作为模板精修的高级 AI 模式，不要把全库浏览器塞进 `/workbench/doc` 当主入口。

设计 1 的优势是入口贴近原材料。文章详情页已经有 `framework + structure/format/reasoning` 四卡，用户在读一篇 Document 时发起“蒸馏成模板”符合心智；也和未来“文章视图 / 模板视图”合并目标自洽：文章视图负责选择来源，模板视图负责查看、编辑、版本管理和绑定关系。缺点是详情页会变重，多文档浏览器容易和列表页重复，所以建议用抽屉/弹窗三步走：选来源、选目标模板、审阅候选版本。

设计 2 的优势是适合对话式微调，AI 可以边问边改；但它会把 `/workbench/doc` 从创作台扩成全库管理台，和 `/doc-collections`、`/document-templates` 形成第三套模板入口。当前 Workbench 已经有 @模板作为消费入口，最好继续定位为“使用模板写/改 Document”，不是模板资产管理中心。

重点：设计 1 里“蒸馏完成后所有被选文档绑定的模板同步更新”不建议采用。这是危险副作用。被选文档只是蒸馏来源，不等于用户同意改它们的模板归属；多篇来源可能本来绑定不同模板，强行统一会破坏预期。

更安全语义：

- “蒸馏来源”与“模板绑定”分离。
- 蒸馏结果默认生成一个候选模板版本：新建模板 v1，或给目标模板创建 `version_no + 1`。
- 是否设为默认版本，需要用户确认，并显示会影响多少已绑定该模板的 Document 的未来 AI 操作。
- 被选 Document 的绑定默认不变。
- 只提供显式后续动作：绑定当前 Document、绑定未绑定来源、逐个重绑来源；对已绑定其他模板的 Document 必须显示冲突并逐项确认。

长期 IA：把 `/doc-collections` 和 `/document-templates` 合成一个“Document 知识库”页面，两种视图：文章视图负责浏览、抽取、蒸馏；模板视图负责范式、版本、绑定文档列表。`/workbench/doc` 继续通过 @模板读取范式，并可从模板 chip 跳转到模板视图。  
