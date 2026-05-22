# 评审反馈记录

## 文档信息

- Task ID: `202605221404-profile-card-output-cleanup`
- 日期: 2026-05-22

## agy 评审

### 评审结论

`agy` 对需求、现状、设计和代码做只读评审，结论为“有条件通过”。

### 必须修改意见

`agy` 指出 `containsProfileCardPreambleNoise` 在正文前 800 字符内全文匹配“以下是”“下面是”，会误伤正常中文技术文档，例如“以下是 Gin 框架核心模块的分析”。该意见成立。

处理结果：已采纳。

- 不再对正文做“以下是/下面是”的宽泛子串拦截。
- `isConversationalPreamble` 改为只识别明显包装句，例如“以下是根据...生成的报告/文章/文档”。
- `containsProfileCardPreambleNoise` 改为只检查标题后的前三条非空正文行，并复用对话式前缀判定，避免正文中的普通过渡词误判。
- 新增 `TestValidateProjectProfileCardMarkdownAllowsLegitimateChineseTransition`，覆盖合法“以下是...”正文。

### 建议修改意见

`agy` 建议降低英文版中文正文检测的 CJK 最小门槛，避免极短中文输出漏过。该意见合理。

处理结果：已采纳。

- `looksLikeChineseProse` 的 CJK 门槛从 `>=20` 调整为 `>=10`，仍保留 `cjk*3 > latin` 比例条件，降低漏报而不过度拦截包含少量中文引用的英文文档。

`agy` 建议部署后重新触发目标项目 Profile Card 生成，覆盖线上坏数据。该意见成立，纳入验证计划。

## 当前代理判断

`agy` 对主链路的正面判断合理：本次修复已经形成 prompt 约束、synthesis 语言注入、清洗、校验、失败重试、拒绝坏数据落库的多层防线。其指出的正文误判问题确实会影响中文文档可用性，已修正并补测试。
