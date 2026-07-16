# 04 验证（Claude 独立验收）

- **task-id**：202607161906-paradigm-peek-drawer

## 一、红线独立核查（静态）

| 项 | 手段 | 结果 |
| --- | --- | --- |
| 详情页直链归零 | `grep -rnF 'href={\`/paradigms/\${'`（**教训：ugrep 把 `{` 当量词，非 -F 会静默零匹配**） | ✅ 全仓唯一命中 = 抽屉 footer owner 编辑链（设计允许项） |
| SoulStrip 内联面板整删 | `grep drawerId` | ✅ 零命中，-335 行净删 |
| 保护域零 diff | diff --stat 对照 | ✅ 后端/openapi/FilterRail/ParadigmViewTitle/筛选 hook/融合页未触碰 |
| 越界点定性 | ResolvedReferencesIndicator diff | ✅ composer 引用下拉残存的详情直链一并改道抽屉——合理收编，放行；studio 测试仅补 Provider 包装 |
| queryKey 复用 | 通读抽屉 | ✅ detail/versions/links 与既有形状一致，缓存互通 |

## 二、门禁

`npm run gate`：exit 0（729 测试全绿）。

## 三、部署 + 浏览器验收（真实栈，真实登录）

verify-peek-drawer.cjs 最终一轮全绿：

- **原地浮窗**：空间页点卡片 → 路径保持 `/paradigms/document` 不变，仅追加 `?paradigm=<id>`，抽屉滑入（标题/徽章/摘要/正文/绑定实例区/footer 动作齐全）。
- **三关闭途径**：ESC / X / 背板均关闭且 URL 参数清除。
- **深链**：直接访问 `?paradigm=<id>` 自动还原抽屉。
- **双向穿梭闭环**：抽屉内点绑定实例行 → 真实跳到 `/doc-collections/f07f02e5…`；在该文章页点灵魂条 chip → 原地再开抽屉（空文档范式）。
- **owner 门禁正反例**：own 范式抽屉有 Edit；平台公开范式（项目导读文档，owner=platform）无 Edit。
- **列表层可见性**：doc-collections 预览栏出现「✦ Paradigms + chips + Extract」行。
- CONSOLE_ERRORS: 0；截图 d1–d5 目测通过（背板毛玻璃、徽章行、证据链接、空态文案均在线）。

## 四、验收过程修正（脚本侧 4 处，实现零缺陷）

1. 卡片触发钮选择器误击移动端筛选栏节头 → 改用 `aria-label^="Open paradigm"` 精确定位。
2. 绑定实例区断言：CSS `uppercase` 使 innerText 返回大写，正则加 `/i`。
3. 深链取 id：页面裸 fetch 无鉴权头拿不到数据 → 改从 UI 开抽屉后读 URL 参数。
4. 首卡零绑定导致穿梭链跳过 → 定向挑「Linked instances (N>0)」的卡再走闭环。
