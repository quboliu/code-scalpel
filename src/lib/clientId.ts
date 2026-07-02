const HEX: string[] = []

for (let i = 0; i < 256; i += 1) {
  HEX[i] = i.toString(16).padStart(2, '0')
}

function fillRandomBytes(bytes: Uint8Array): Uint8Array {
  const cryptoObj = globalThis.crypto
  if (cryptoObj?.getRandomValues) return cryptoObj.getRandomValues(bytes)

  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256)
  }
  return bytes
}

export function createUuidV4(): string {
  const bytes = fillRandomBytes(new Uint8Array(16))

  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80

  return (
    HEX[bytes[0]] +
    HEX[bytes[1]] +
    HEX[bytes[2]] +
    HEX[bytes[3]] +
    '-' +
    HEX[bytes[4]] +
    HEX[bytes[5]] +
    '-' +
    HEX[bytes[6]] +
    HEX[bytes[7]] +
    '-' +
    HEX[bytes[8]] +
    HEX[bytes[9]] +
    '-' +
    HEX[bytes[10]] +
    HEX[bytes[11]] +
    HEX[bytes[12]] +
    HEX[bytes[13]] +
    HEX[bytes[14]] +
    HEX[bytes[15]]
  )
}
