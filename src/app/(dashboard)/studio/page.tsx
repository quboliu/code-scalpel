import { Suspense } from 'react'

import StudioShell from '@/components/studio/StudioShell'

export const dynamic = 'force-dynamic'

// Studio (route /studio): the annotation-based AI co-creation workbench.
// task 202607050629：启用深链（?space=<projectId>&path=<path> / ?doc=<nodeId>），
// 支持从 codeset Space 页「编辑」跳入并自动选中项目空间与文件。
export default function StudioPage() {
  return (
    <Suspense>
      <StudioShell enableDeepLink />
    </Suspense>
  )
}
