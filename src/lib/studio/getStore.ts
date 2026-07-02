import type { StudioStore } from './store'
import { mockStore } from './mockStore'
import { realStore } from './realStore'

/* The one place that picks a StudioStore implementation (ADR-0005). The studio_node
   backend is live, so the real store is the default; set NEXT_PUBLIC_STUDIO_REAL=0 to fall
   back to the in-memory mock (offline/demo). The UI never imports a concrete store
   directly — only this. */
export function getStudioStore(): StudioStore {
  return process.env.NEXT_PUBLIC_STUDIO_REAL === '0' ? mockStore : realStore
}
