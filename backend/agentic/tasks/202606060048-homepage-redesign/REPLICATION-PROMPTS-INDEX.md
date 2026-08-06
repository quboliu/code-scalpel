# 像素级前端复刻 Prompt —— 索引与验收

- **task-id**:202606060048-homepage-redesign(复刻 prompt 子任务)
- **目标**:为 v2/v3/v4/v5 全部 19 张设计稿,各产出一份"像素级前端复刻 prompt"(.md),让 LLM/Codex 照此实现出近乎零偏差的前端。
- **方法**:1 份金标准(v2/anatomy 手写)+ 18 份经 Workflow 并行生成(每图:生成 → 对照原图打分 → 不达标自动补强),主程做最终逐项验收。
- **统一标准**:基准画布 **1536×1024**;每份必含 设计令牌表(逐一取真实 hex)、坐标系说明、**全元素位置总表(px)**、逐组件细描(文案逐字誊录)、复杂组件的方案分析+非确定性建议+发散技术思路、验收清单。

## 清单(全部已落盘 `mockups/<v>/<img>-frontend-replication.prompt.md`)

| 版本 | 图 | 行数 | 验收 |
|---|---|---|---|
| v2 | anatomy(金标准,含坐标系+叠层几何) | 352 | ✅ 手写基准 |
| v2 | hero | 669 | ✅ 深读确认 |
| v2 | map | 659 | ✅ critic+revise |
| v2 | capabilities | 504 | ✅ critic+revise |
| v3 | hero(等距城市/legend/stats/view-controls 齐) | 537 | ✅ 深读确认(曾 52→补强) |
| v3 | map | 734 | ✅ |
| v3 | pillars | 605 | ✅ |
| v3 | features | 555 | ✅ **主程返工**:曾被误判暗色,已按真实亮色 `#F4F6FA` 重写 |
| v3 | observability | 652 | ✅ |
| v4 | hero | 587 | ✅ |
| v4 | map | 628 | ✅ |
| v4 | pillars | 720 | ✅ |
| v4 | features | 771 | ✅ |
| v4 | proof | 412 | ✅ |
| v5 | hero | 834 | ✅ 深读确认(质量最佳;critic 失败但本体优秀) |
| v5 | map | 682 | ✅ |
| v5 | anatomy | 611 | ✅ |
| v5 | features | 745 | ✅ |
| v5 | observability | 607 | ✅ |

## 验收发现与处置

- **结构体检(全 18)**:令牌 hex(85–213 个/份)、坐标系、位置总表、方案/发散分析、验收清单 —— **无一项缺失**。
- **主题正确性**:逐份核背景令牌。**唯一缺陷 = v3/features 被上游 critic 在"文件不存在"时凭空臆想成暗色 `#14161B`、revise 据此做反**;主程发现后派 agent 按真实亮色 `#F4F6FA` 彻底重写,并加"配色铁律"红线。其余 17 份背景令牌均为正确亮色。
- **深读确认**:v5/hero(critic 步骤失败、未经补强,但本体极详尽,通过)、v3/hero(补强后等距城市+三面板齐全)、v3/features(返工后正确)。
- **教训**:见记忆 `lessons_ui_replication_prompt.md` —— LLM critic 会在读不到内容时幻觉补全,主程的逐项人工验收不可省。

## 用法

把任一 `<img>-frontend-replication.prompt.md` 连同同目录 `<img>.png` 一起喂给 Codex,要求"严格按 prompt 实现 `<Section>.tsx`",即可得到高保真复刻。
