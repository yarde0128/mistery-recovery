import { AlignLeft, ChevronsRight } from 'lucide-react'
import { useTypewriter } from './useTypewriter'

interface NarrativeLogProps {
  paragraphs: string[]
  animate: boolean
  onTick?: () => void
}

export function NarrativeLog({ paragraphs, animate, onTick }: NarrativeLogProps) {
  const narration = paragraphs.join('\n\n')
  const writing = useTypewriter(narration, animate, 24, onTick)

  return (
    <section className="narrative" aria-labelledby="narrative-title">
      <div className="panel-heading">
        <h3 id="narrative-title"><AlignLeft size={16} /> 行车记录</h3>
        {writing.typing && (
          <button type="button" className="quiet-button" onClick={writing.skip}>
            跳过打字 <ChevronsRight size={14} />
          </button>
        )}
      </div>
      <div className={'story-copy' + (writing.typing ? ' story-copy--typing' : '')} onClick={writing.skip}>
        <div className="story-copy-size" aria-hidden="true">{narration}</div>
        <div className="story-copy-typed" aria-hidden="true">{writing.text}{writing.typing && <i className="typing-cursor" />}</div>
        <div className="sr-only" aria-live="polite">{narration}</div>
      </div>
    </section>
  )
}
