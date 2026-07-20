import { DisabledModuleNotice } from '@/platform/modules/disabled-module-notice'
import { getModuleById } from '@/platform/modules/registry'
import { safeRedirect } from '@/lib/safeRedirect'
import type { ModuleId } from '@/platform/modules/types'

/**
 * /module-disabled —— 模块被部署功能开关关闭时的落地页（P18）。
 * middleware 对命中已禁用模块的路径做 rewrite（地址栏保持原路径），
 * 并以 ?module=<id>&from=<原路径> 把上下文带过来；两个参数都不可信。
 */
export default function ModuleDisabledPage({
    searchParams,
}: {
    searchParams?: {
        module?: string | string[]
        from?: string | string[]
    }
}) {
    const rawModule = Array.isArray(searchParams?.module) ? searchParams?.module[0] : searchParams?.module
    const rawFrom = Array.isArray(searchParams?.from) ? searchParams?.from[0] : searchParams?.from

    const manifest = rawModule ? getModuleById(rawModule as ModuleId) : undefined
    // 带了 module 但注册表查无此模块 = 脏链接：warn 一次暴露来源，页面按通用模块名降级渲染，
    // 不崩溃。直连 /module-disabled（无 module 参数）属正常缺省，不 warn。
    if (rawModule && !manifest) {
        console.warn(`[module-disabled] unknown module id: ${rawModule}`)
    }

    // from 必须经 safeRedirect() 归一：非法/缺失一律回退 /codesets。归一后的 path
    // 才交给 notice 展示并作为「重试访问」目标——攻击者原文永不出现在页面上。
    const from = safeRedirect(rawFrom)

    return <DisabledModuleNotice labelKey={manifest?.labelKey} from={from} />
}
