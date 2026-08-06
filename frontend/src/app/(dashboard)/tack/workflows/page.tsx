import { redirect } from 'next/navigation'

// P35 #1（T6-H）：/tack/workflows 是旧入口的 redirect-only 兼容 alias，真实承载页是
// /tack/skills?mode=strategy（策略工作流已并入 Skills 的 strategy 模式）。
//
// 必须走服务端 redirect()（Next 默认 307 临时语义）：旧的客户端实现要等
// hydration 后才执行路由替换，首屏会先渲染空页再闪跳；服务端 307 则让浏览器
// 与爬虫在响应层直接落到目标 URL。之所以是临时而非永久 308：旧 alias 仍需
// 保持可随时调整或下线，不能钉死 308 缓存。
//
// 兼容面保持：tack/layout.tsx 中 /tack/skills tab 的 aliases 仍含 '/tack/workflows'，
// Cody page context 与既有 tack.workflows i18n 均为兼容资料，本页不得删除。
// 行为契约由 e2e/nav-alignment.spec.ts 的 P35 用例钉住（最终 URL 须为
// /tack/skills?mode=strategy 且 Strategy／策略工作流可见），客户端 → 服务端
// 的转换不应改变该契约，故本轮不改测试。
export default function WorkflowsRedirect() {
    redirect('/tack/skills?mode=strategy')
}
