import { redirect } from 'next/navigation'

// /skills 曾是与 /tack/skills 打同一端点（agent.listSkills）的重复浏览视图，
// 建仓后零维护、顶部导航自 2026-06-28 起硬过滤。技能的正式家在 Tack 控制台，
// 本路由保留做兼容 alias（Cody 导航 / market 深链 / 旧收藏）。
export default function SkillsRedirect() {
    redirect('/tack/skills')
}
