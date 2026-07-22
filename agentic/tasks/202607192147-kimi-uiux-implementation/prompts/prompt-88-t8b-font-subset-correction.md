# T8-B 审计返修：Noto Sans SC `next/font` subset 类型错误

模型／任务：继续**同一** Kimi K3 session `session_aab262b2-e1f1-486d-a75c-96759b3eeb6c`，只修复以下已由 Codex 真实 TypeScript 门禁证实的问题。不要开始 T8-C，也不要重新实施 T8-B 其它内容。

## 已证实失败

Codex 在 T8-B lane 运行：

```text
npx vitest run src/__tests__/home/home-page-uiux.test.tsx  →  1 file / 15 tests 通过
npm run typecheck                                  → 失败
src/app/layout.tsx(25,24): error TS2322:
Type '"chinese-simplified"' is not assignable to type
'"latin" | "latin-ext" | "vietnamese" | "cyrillic"'.
```

根因：此仓库实际 Next 14.2.35 的 `next/font/google` 类型定义中，`Noto_Sans_SC` 仅接受上述 subset union；你写入的 `chinese-simplified` 不可编译。不能用 `as any`、`@ts-ignore` 或改类型定义绕过。

## 唯一写入白名单

1. `src/app/layout.tsx`：把 `Noto_Sans_SC` 配置改为**类型合法**的 subset 组合，同时保持 `next/font/google` 自托管、`--font-noto-sans-sc` 变量、server layout 和无客户端注入的原方案；
2. `src/__tests__/home/home-page-uiux.test.tsx`：仅当现有断言必须随真实、合法配置调整时才改；不得削弱字体自托管／server 边界断言；
3. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t8b-home.md`：追加本次 Codex 审计返修，准确说明首轮 typecheck 失败原因、修复原则与待 Codex 复验状态；
4. 本 prompt 不改。

禁止修改任何其他文件，尤其是 shared/Hero/Footer/page、messages、globals、依赖、配置、commands.md。

## 验收

- `layout.tsx` 不再包含字符串 `chinese-simplified`；
- 不含 `as any`、`@ts-ignore` 或其它规避类型的写法；
- 保持 Space Grotesk、Noto Sans SC、JetBrains Mono 三个 `next/font/google` 自托管字体与三个变量；
- 不运行任何终端、Git、测试、lint/typecheck/build、服务/端口/浏览器/Docker/网络/部署或 subagent。

完成后停止；最终回复仅列修改文件、合法 subset 的选择、报告位置和未运行命令。
