import { DEATHS, ENDINGS, RULES } from '../data/stops'
import type { DeathCause, EndingId, RuleId, SurvivalGrade } from '../types/game'

const ARCHIVE_PREFIX = 'ghost-bus.archive.v1.'
const GRADES: readonly SurvivalGrade[] = ['S', 'A', 'B']

export interface RunRecord {
  rules: RuleId[]
  ending?: { id: EndingId; cause?: DeathCause; grade?: SurvivalGrade }
}

export type Archive = Record<string, RunRecord>

function isEntry<Key extends string>(value: unknown, table: Record<Key, unknown>): value is Key {
  return typeof value === 'string' && Object.hasOwn(table, value)
}

function parseRun(value: string | null): RunRecord | undefined {
  if (value === null) return
  try {
    const saved = JSON.parse(value)
    if (!saved || !Array.isArray(saved.rules)) return
    const rules = saved.rules.filter((rule: unknown): rule is RuleId => isEntry(rule, RULES))
    const result: RunRecord = { rules: [...new Set<RuleId>(rules)] }
    const ending = saved.ending
    if (isEntry(ending?.id, ENDINGS)) {
      result.ending = {
        id: ending.id,
        cause: ending.id === 'ENDING_RULE_DEATH' && isEntry(ending.cause, DEATHS) ? ending.cause : undefined,
        grade: ending.id === 'ENDING_SURVIVE' ? GRADES.find((grade) => grade === ending.grade) : undefined,
      }
    }
    return result
  } catch {
    return undefined
  }
}

export function readArchive(): Archive {
  const archive: Archive = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key?.startsWith(ARCHIVE_PREFIX)) continue
      const run = parseRun(localStorage.getItem(key))
      const id = key.slice(ARCHIVE_PREFIX.length)
      if (run && /^\d+-\d+-\d+-\d+$/.test(id)) archive[id] = run
    }
  } catch {
    // The current page can still keep an in-memory archive when browser storage is blocked.
  }
  return archive
}

export function createRunId() {
  return crypto.getRandomValues(new Uint32Array(4)).join('-')
}

export function saveRun(id: string, run: RunRecord): boolean {
  try {
    localStorage.setItem(ARCHIVE_PREFIX + id, JSON.stringify(run))
    return true
  } catch {
    return false
  }
}

export function summarizeArchive(archive: Archive) {
  let completed = 0
  const endings: Partial<Record<EndingId, { count: number; bestGrade?: SurvivalGrade }>> = {}
  const deaths: Partial<Record<DeathCause, number>> = {}
  const rules = new Set<RuleId>()

  for (const run of Object.values(archive)) {
    run.rules.forEach((rule) => rules.add(rule))
    if (!run.ending) continue
    completed++
    const { id, cause, grade } = run.ending
    const previous = endings[id]
    endings[id] = {
      count: (previous?.count ?? 0) + 1,
      bestGrade: GRADES.find((candidate) => candidate === grade || candidate === previous?.bestGrade),
    }
    if (cause) deaths[cause] = (deaths[cause] ?? 0) + 1
  }
  return { completed, endings, deaths, rules }
}
