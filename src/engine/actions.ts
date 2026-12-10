import type { RuleInterceptor } from './types'

export const MAX_TRIGGER_DEPTH = 50
export const MAX_ACTIONS_PER_QUEUE = 2048

export type QueueLimit = 'depth' | 'actions'

interface QueueOptions<State, Action> {
  reduce: (state: State, action: Action) => readonly Action[] | void
  rules?: readonly RuleInterceptor<State, Action>[]
  isTerminal?: (state: Readonly<State>) => boolean
  onLimit: (state: State, limit: QueueLimit) => void
}

interface Entry<Action> {
  action: Action
  depth: number
  beforeApplied?: boolean
}

export class ActionQueue<State, Action> {
  private readonly rules: readonly RuleInterceptor<State, Action>[]

  constructor(private readonly options: QueueOptions<State, Action>) {
    this.rules = [...(options.rules ?? [])].sort((left, right) => left.priority - right.priority)
  }

  execute(draft: State, initial: readonly Action[]): void {
    const pending: Entry<Action>[] = []
    const push = (effects: readonly Action[], depth: number) => {
      for (let index = effects.length - 1; index >= 0; index -= 1) {
        pending.push({ action: effects[index]!, depth })
      }
    }
    push(initial, 0)

    let processed = 0
    while (pending.length > 0 && !this.options.isTerminal?.(draft)) {
      const entry = pending.pop()!
      if (entry.depth >= MAX_TRIGGER_DEPTH || processed >= MAX_ACTIONS_PER_QUEUE) {
        this.options.onLimit(draft, entry.depth >= MAX_TRIGGER_DEPTH ? 'depth' : 'actions')
        return
      }

      let action = entry.action
      if (!entry.beforeApplied) {
        processed += 1
        const effects: Action[] = []
        let canceled = false
        for (const rule of this.rules) {
          const result = rule.before?.(action, draft)
          if (!result) continue
          if (result.effects) effects.push(...result.effects)
          if (result.action !== undefined) action = result.action
          if (result.cancel) {
            canceled = true
            break
          }
        }
        if (effects.length > 0) {
          if (!canceled) pending.push({ action, depth: entry.depth, beforeApplied: true })
          push(effects, entry.depth + 1)
          continue
        }
        if (canceled) continue
      }

      const followups = this.options.reduce(draft, action) ?? []
      const reactions = this.rules.flatMap(rule => rule.after?.(action, draft) ?? [])
      // Rules react to the settled action before its ordinary follow-ups.
      push([...reactions, ...followups], entry.depth + 1)
    }
  }
}
