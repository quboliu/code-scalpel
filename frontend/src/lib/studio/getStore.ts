import type { StudioStore } from './store'
import type { StudioScope } from './scope'
import { mockStore } from './mockStore'
import { realStore } from './realStore'
import { getSpaceStudioStore } from './spaceStore'

/* The one place that picks a StudioStore implementation (ADR-0005). 个人空间走
   studio_node 后端（NEXT_PUBLIC_STUDIO_REAL=0 时回退内存 mock）；codeset scope
   走 project-space 适配器（按 projectId 缓存实例以保住 revision 缓存）。
   The UI never imports a concrete store directly — only this. */
export function getStudioStore(scope?: StudioScope): StudioStore {
  if (scope?.kind === 'codeset') return getSpaceStudioStore(scope.projectId)
  return process.env.NEXT_PUBLIC_STUDIO_REAL === '0' ? mockStore : realStore
}
