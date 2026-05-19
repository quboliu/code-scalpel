/**
 * /graph-templates —— Deprecated route.
 *
 * templates → diagram-sets 融合 M5（task 202605182307）：
 * 列表入口已迁移到 /diagram-sets。此路由保留只为兼容旧书签 / 历史链接，
 * 立刻 server-side 302 到新位置。冷却 30 天后另起任务物理删除此文件。
 */
import { redirect } from 'next/navigation'

export default function GraphTemplatesRedirect() {
    redirect('/diagram-sets')
}
