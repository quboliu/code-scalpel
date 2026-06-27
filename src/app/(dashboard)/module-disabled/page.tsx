import { DisabledModuleNotice } from '@/platform/modules/disabled-module-notice'
import { getModuleById } from '@/platform/modules/registry'
import type { ModuleId } from '@/platform/modules/types'

export default function ModuleDisabledPage({
    searchParams,
}: {
    searchParams?: {
        module?: string
    }
}) {
    const manifest = searchParams?.module ? getModuleById(searchParams.module as ModuleId) : undefined
    return <DisabledModuleNotice labelKey={manifest?.labelKey} />
}
