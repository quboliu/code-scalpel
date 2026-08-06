import { twMerge } from 'tailwind-merge'

/** Minimal className combiner: drop falsy, join, then tailwind-merge to
    de-dupe conflicting utilities. v2 has no clsx; this covers the ported
    doc-collection components that expect a `cn(...)` helper. */
export function cn(...inputs: Array<string | false | null | undefined>): string {
  return twMerge(inputs.filter(Boolean).join(' '))
}
