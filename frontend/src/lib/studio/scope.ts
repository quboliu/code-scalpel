/* Studio 空间作用域（task 202607050629-space-studio-unify）：
   「我的空间」= 现有个人 studio_node 树；「项目空间」= 某 codeset 的 project space。
   同一 StudioShell 通过 scope 切换两类存储实现（ADR-0005 的第三个实现落位）。 */

export type StudioScope =
  | { kind: 'personal' }
  | { kind: 'codeset'; projectId: string; projectName?: string }

export const PERSONAL_SCOPE: StudioScope = { kind: 'personal' }

export function scopeKey(scope: StudioScope): string {
  return scope.kind === 'personal' ? 'personal' : `codeset:${scope.projectId}`
}

export function sameScope(a: StudioScope, b: StudioScope): boolean {
  return scopeKey(a) === scopeKey(b)
}
