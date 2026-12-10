// A value and the next 32-bit state travel together so saved states replay exactly.
export function randomFloat(seed: number): [value: number, nextSeed: number] {
  const nextSeed = (seed + 0x6d2b79f5) >>> 0
  let value = nextSeed
  value = Math.imul(value ^ (value >>> 15), value | 1)
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
  return [((value ^ (value >>> 14)) >>> 0) / 4294967296, nextSeed]
}

export function shuffle<T>(items: readonly T[], seed: number): [shuffled: T[], nextSeed: number] {
  const shuffled = [...items]
  let nextSeed = seed
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const [value, updatedSeed] = randomFloat(nextSeed)
    nextSeed = updatedSeed
    const other = Math.floor(value * (index + 1))
    const currentItem = shuffled[index]!
    shuffled[index] = shuffled[other]!
    shuffled[other] = currentItem
  }
  return [shuffled, nextSeed]
}

export function seedFromText(input: string): number {
  const normalized = input.trim()
  if (/^\d{1,10}$/.test(normalized)) return Number(normalized) >>> 0
  let hash = 0x811c9dc5
  for (let index = 0; index < normalized.length; index += 1) {
    hash = Math.imul(hash ^ normalized.charCodeAt(index), 0x01000193)
  }
  return hash >>> 0
}
