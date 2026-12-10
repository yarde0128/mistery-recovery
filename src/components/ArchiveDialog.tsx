import { Archive as ArchiveIcon, ChevronDown, X } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { DEATHS, ENDINGS, RULES } from '../data/stops'
import { summarizeArchive } from '../engine/archive'
import type { Archive } from '../engine/archive'
import type { DeathCause, EndingId } from '../types/game'

interface ArchiveDialogProps {
  archive: Archive
  open: boolean
  storageError: boolean
  onClose: () => void
}

export function ArchiveDialog({ archive, open, storageError, onClose }: ArchiveDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal()
    else if (!open && dialog.current?.open) dialog.current.close()
  }, [open])

  const summary = useMemo(() => summarizeArchive(archive), [archive])
  const endings = Object.keys(ENDINGS) as EndingId[]
  const deaths = Object.keys(DEATHS) as DeathCause[]
  const knownEndings = endings.filter((id) => summary.endings[id])
  const knownDeaths = deaths.filter((id) => summary.deaths[id])

  return (
    <dialog className="archive-dialog" ref={dialog} aria-labelledby="archive-title" onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <div className="archive-frame">
        <header className="archive-header">
          <div>
            <h2 id="archive-title"><ArchiveIcon size={20} /> 死因档案</h2>
            <p>已结算行程 {summary.completed} 次 · {storageError ? '仅保留于当前页面' : '保存在此浏览器'}</p>
          </div>
          <button type="button" className="archive-close" aria-label="关闭死因档案" onClick={onClose}><X size={20} /></button>
        </header>
        <div className="archive-body">
          <section className="archive-section">
            <h3>已解锁结局 <span>{knownEndings.length} / {endings.length}</span></h3>
            {knownEndings.length === 0 ? <p>还没有记录到结局。</p> : (
              <ul>{knownEndings.map((id) => {
                const ending = summary.endings[id]!
                return (
                  <li key={id}>
                    <strong>{ENDINGS[id].title}</strong>
                    <span>{ending.bestGrade ? '最高 ' + ending.bestGrade + ' 级 · ' : ''}{ending.count} 次</span>
                  </li>
                )
              })}</ul>
            )}
          </section>
          <section className="archive-section archive-section--deaths">
            <h3>已记录死因 <span>{knownDeaths.length} / {deaths.length}</span></h3>
            {knownDeaths.length === 0 ? <p>还没有记录到厉鬼袭击死因。</p> : (
              <ul>{knownDeaths.map((id) => {
                const death = DEATHS[id]
                const rule = RULES[death.rule]
                return (
                  <li key={id}>
                    <details className="archive-death">
                      <summary><strong>{death.title}</strong><span>{summary.deaths[id]} 次 <ChevronDown size={14} /></span></summary>
                      <p>{death.text}</p>
                      <p><strong>{rule.title}</strong> {rule.text}</p>
                    </details>
                  </li>
                )
              })}</ul>
            )}
          </section>
          <section className="archive-section archive-section--rules">
            <h3>已发现规律 <span>{summary.rules.size} / {Object.keys(RULES).length}</span></h3>
            {summary.rules.size === 0 ? <p>沿途发现的规律会归入这里。</p> : (
              <ul>{[...summary.rules].map((id) => (
                <li key={id}><strong>{RULES[id].title}</strong><p>{RULES[id].text}</p></li>
              ))}</ul>
            )}
          </section>
        </div>
      </div>
    </dialog>
  )
}
