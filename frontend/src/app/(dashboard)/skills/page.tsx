import { redirect } from 'next/navigation'

// /skills 曾是与 /tack/skills 打同一端点（agent.listSkills）的重复浏览视图，
// 建仓后零维护、顶部导航自 2026-06-28 起硬过滤。技能的正式家在 Tack 控制台，
// 本路由保留做兼容 alias（Cody 导航 / market 深链 / 旧收藏）。
//
// F-GLOBAL-1 注记：此处的服务端 redirect()（307 语义）是**有意保留**的临时
// redirect，同时兼任 skills 模块门 alias（middleware 对 /skills 的模块开关判定
// 先于页面执行）。不升级 permanentRedirect(308)、不引入中间页；行为由
// e2e/nav-alignment.spec.ts 的 P26 契约钉住。
export default function SkillsRedirect() {
    redirect('/tack/skills')
}
