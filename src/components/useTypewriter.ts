import { useEffect, useState } from 'react'

export function useTypewriter(text: string, animate: boolean, cadence: number, onTick?: () => void) {
  const [length, setLength] = useState(0)
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const typing = animate && !reducedMotion && length < text.length
  useEffect(() => {
    if (!typing) return
    const timer = window.setTimeout(() => {
      setLength((current) => current + (text.codePointAt(current)! > 0xffff ? 2 : 1))
      onTick?.()
    }, cadence)
    return () => window.clearTimeout(timer)
  }, [typing, text, length, cadence, onTick])

  return {
    typing,
    text: typing ? text.slice(0, length) : text,
    skip: () => setLength(text.length),
  }
}
