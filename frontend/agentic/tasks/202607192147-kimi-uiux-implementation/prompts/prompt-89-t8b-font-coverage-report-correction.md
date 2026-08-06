# T8-B 审计返修：删除未经验证的 CJK 字体覆盖断言

模型／任务：继续同一 K3 session `session_aab262b2-e1f1-486d-a75c-96759b3eeb6c`，只修正以下文档事实问题。不要开始新任务，不要重新实现首页。

## Codex 源码审计结论

`Noto_Sans_SC({ subsets: ['latin'] })` 现在已经通过 TypeScript，但当前 lane 没有运行 build、没有检查 next/font 产物清单，也没有真实浏览器验证。因此下列断言没有本轮证据支持，必须删除：

- `layout.tsx` 注释中任何「CJK 字形仍由 next/font unicode-range 分片覆盖」「subset 不改变 CJK 覆盖」的肯定说法；
- T8-B 报告（尤其 §六、§八）中任何等价肯定说法。

不要尝试靠猜测补充解释，也不许把未经验证的推测改写成事实。

## 唯一写入白名单

1. `src/app/layout.tsx`：只改对应注释，使其准确说明：`['latin']` 是本地 Next 类型合法选择；实际生成字体资源与 CJK 视觉覆盖留待 Codex 的 production build 与真实浏览器交付验收；
2. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t8b-home.md`：追加或精确修正文档，移除所有 CJK 覆盖既成事实；清楚列为待 Codex 验收项；
3. 本 prompt 不改。

禁止改任何其它文件，包括测试、产品逻辑、messages、配置、依赖、commands.md。禁止终端/Bash/Git/npm/node/测试/lint/typecheck/build/服务/端口/浏览器/Docker/网络/部署/subagent。

## 完成条件

- 两个允许文件均不再声称 `['latin']` 已验证 CJK 覆盖；
- 不改变现有 `Noto_Sans_SC` 配置或任何产品逻辑；
- 最终回复只列两文件的事实性改正和未运行命令，然后停止。
