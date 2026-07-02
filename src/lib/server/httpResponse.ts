const NULL_BODY_STATUSES = new Set([204, 205, 304])

export function hasNullBodyStatus(status: number): boolean {
  return NULL_BODY_STATUSES.has(status)
}

export function responseBodyForStatus(status: number, body: string | null | undefined): BodyInit | null {
  if (hasNullBodyStatus(status)) return null
  return body ?? ''
}
