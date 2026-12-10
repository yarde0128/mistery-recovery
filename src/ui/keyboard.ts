export function shortcutKey(event: KeyboardEvent): string | null {
  if (event.defaultPrevented || event.isComposing || event.repeat
    || event.altKey || event.ctrlKey || event.metaKey) return null
  const target = event.target
  if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) {
    return null
  }
  return event.key.toLowerCase()
}

export function hasOpenDialog(): boolean {
  return document.querySelector('dialog[open]') !== null
}
