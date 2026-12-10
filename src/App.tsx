import { Archive, BusFront, MapPin, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { ArchiveDialog } from './components/ArchiveDialog'
import { BusHeaderHUD } from './components/BusHeaderHUD'
import { ChoicePanel } from './components/ChoicePanel'
import { EndingScreen } from './components/EndingScreen'
import { NarrativeLog } from './components/NarrativeLog'
import { NightScene } from './components/NightScene'
import { PlayerStatus } from './components/PlayerStatus'
import { SkinPaperDrawer } from './components/SkinPaperDrawer'
import { NODES } from './data/stops'
import { createRunId, readArchive, saveRun } from './engine/archive'
import type { RunRecord } from './engine/archive'
import { gameReducer, getAvailableChoices, initialState, survivalGrade } from './engine/gameReducer'
import { SoundEngine } from './engine/soundEngine'

const STATION_THEMES = ['误登', '哭坟鬼', '满员超载', '全车熄火', '终局清算', '终点站']

export default function App() {
  const [state, dispatch] = useReducer(gameReducer, undefined, () => initialState())
  const [sound] = useState(() => new SoundEngine())
  const [soundEnabled, setSoundEnabled] = useState(false)
  const [soundError, setSoundError] = useState(false)
  const [archive, setArchive] = useState(readArchive)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const soundRequest = useRef(0)
  const runId = useRef<string>()
  const { deadlineAt, phase, sceneVersion, discoveredRules, endingId, deathCause } = state
  const grade = endingId === 'ENDING_SURVIVE' ? survivalGrade(state) : undefined
  const node = NODES[state.currentNodeId]
  const choices = getAvailableChoices(state)
  const blackout = state.busStatus === 'STALLED'
  const critical = state.revivalRate >= 70
  const impact = phase === 'PLAYING'
    ? state.lastRevivalCost >= 25 || node.ambientEffect === 'GLITCH' || node.ambientEffect === 'BLOOD'
    : endingId === 'ENDING_REVIVAL'
  const ambient = blackout ? 'blackout' : (node.ambientEffect ?? 'NORMAL').toLowerCase()
  const start = useCallback(() => dispatch({ type: 'START', now: performance.now() }), [])
  const choose = useCallback((choiceId: string) => {
    dispatch({ type: 'CHOOSE', choiceId, sceneVersion, now: performance.now() })
  }, [sceneVersion])
  const markPaper = (entryId: string) => dispatch({ type: 'TOGGLE_SUSPICION', entryId, sceneVersion, now: performance.now() })
  const typeTick = useCallback(() => sound.tick(), [sound])

  useEffect(() => () => sound.dispose(), [sound])
  useEffect(() => {
    sound.setScene({
      playing: phase === 'PLAYING',
      status: state.busStatus,
      stopIndex: state.stopIndex,
      heartbeat: critical || (blackout && deadlineAt !== null),
    })
  }, [sound, phase, state.busStatus, state.stopIndex, critical, blackout, deadlineAt])

  useEffect(() => {
    if (phase === 'TITLE') {
      runId.current = undefined
      return
    }
    const id = runId.current ?? (runId.current = createRunId())
    const record: RunRecord = { rules: discoveredRules, ending: endingId ? { id: endingId, cause: deathCause, grade } : undefined }
    setArchive((current) => ({ ...current, [id]: record }))
    setStorageError(!saveRun(id, record))
  }, [phase, discoveredRules, endingId, deathCause, grade])

  useEffect(() => {
    const update = () => setArchive((current) => ({ ...current, ...readArchive() }))
    window.addEventListener('storage', update)
    return () => window.removeEventListener('storage', update)
  }, [])

  async function toggleSound() {
    const request = ++soundRequest.current
    setSoundError(false)
    if (soundEnabled) {
      sound.disable()
      setSoundEnabled(false)
      return
    }

    setSoundEnabled(true)
    const ready = await sound.enable()
    if (!ready && request === soundRequest.current) {
      setSoundEnabled(false)
      setSoundError(true)
    }
  }

  useEffect(() => {
    if (deadlineAt === null) return
    const update = () => dispatch({ type: 'TICK', now: performance.now(), sceneVersion })
    const timer = window.setInterval(update, 80)
    document.addEventListener('visibilitychange', update)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', update)
    }
  }, [deadlineAt, sceneVersion])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (archiveOpen) return
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !/^\d$/.test(event.key)) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
      if (phase === 'TITLE' && event.key === '1') {
        event.preventDefault()
        start()
      } else {
        const choice = choices[Number(event.key) - 1]
        if (choice) {
          event.preventDefault()
          choose(choice.id)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, choices, start, choose, archiveOpen])

  const restart = () => {
    dispatch({ type: 'RESTART' })
    window.scrollTo(0, 0)
  }

  return (
    <div className="app min-h-screen bg-coal text-stone-200">
      <header className="topbar">
        <div className="shell topbar-inner">
          <div className="brand">
            <span className="brand-icon"><BusFront size={23} strokeWidth={1.6} /></span>
            <div><h1>灵异公交车</h1><span>GHOST BUS</span></div>
          </div>
          <div className="topbar-actions">
            <button type="button" className="topbar-button" aria-haspopup="dialog" onClick={() => setArchiveOpen(true)}>
              <Archive size={16} /> 死因档案
            </button>
            <button type="button" className="topbar-button" aria-pressed={soundEnabled} onClick={toggleSound}>
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              {soundEnabled ? '静音音效' : '开启音效'}
            </button>
            {soundError && <span className="sr-only" role="status">音效启动失败，可以重试。</span>}
          </div>
        </div>
      </header>

      <main className={'shell game-main ambient--' + ambient + (state.redCandleLit ? ' ambient--candle' : '') + (impact ? ' impact' : '')}>
        {phase === 'ENDING' ? <EndingScreen state={state} onRestart={restart} /> : (
          <>
            <BusHeaderHUD state={state} />
            <div className="game-layout" data-scene={node.id}>
              <div className="min-w-0 scene-column" key={impact ? sceneVersion : 'scene'}>
                <section className="station-card" aria-labelledby="station-title">
                  <NightScene stop={node.stopIndex} blackout={blackout} />
                  <div className="station-copy">
                    <div className="station-index"><MapPin size={15} /> 第 {String(node.stopIndex).padStart(2, '0')} 站</div>
                    <h2 id="station-title">{node.stopTitle}</h2>
                    <p>{STATION_THEMES[node.stopIndex - 1]}</p>
                  </div>
                </section>
                <div className="surface dispatch-panel">
                  <NarrativeLog key={sceneVersion} paragraphs={node.narrative(state)} animate={phase === 'PLAYING'} onTick={typeTick} />
                  <ChoicePanel state={state} node={node} choices={choices} onStart={start} onChoose={choose} onMarkPaper={markPaper} />
                </div>
              </div>
              <aside className="min-w-0 game-sidebar" aria-label="驭鬼者和随身记录">
                <PlayerStatus state={state} choices={choices} onChoose={choose} />
                <SkinPaperDrawer state={state} onSeal={() => dispatch({ type: 'TOGGLE_SEAL', sceneVersion, now: performance.now() })}
                  onMark={markPaper} />
              </aside>
            </div>
          </>
        )}
      </main>
      {phase === 'PLAYING' && critical && <div className="revival-vignette" aria-hidden="true" />}
      {impact && <div key={sceneVersion} className="screen-flash" aria-hidden="true" />}
      <ArchiveDialog archive={archive} open={archiveOpen} storageError={storageError} onClose={() => setArchiveOpen(false)} />
    </div>
  )
}
