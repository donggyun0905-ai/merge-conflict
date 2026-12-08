/**
 * 개발 노트 "나란히": the preview follows the writing. The block the caret is in is scrolled to the
 * same height in the preview as the caret is in the text box.
 */

/** The line the caret is on (0 = first). */
export function caretLine(text: string, caret: number): number {
  let n = 0
  for (let i = 0; i < caret && i < text.length; i++) if (text[i] === '\n') n++
  return n
}

/** Of the blocks' first lines (in order), the index of the last one at or before `line`. */
export function blockAt(starts: number[], line: number): number {
  let at = -1
  for (const [i, s] of starts.entries()) {
    if (s <= line) at = i
    else break
  }
  return at
}

/** How far down the caret is drawn inside the text box (px from its top edge, wrapped lines counted). */
function caretY(ta: HTMLTextAreaElement): number {
  const style = getComputedStyle(ta)
  const mirror = document.createElement('div')
  const copy = [
    'fontFamily',
    'fontSize',
    'fontWeight',
    'fontStyle',
    'letterSpacing',
    'lineHeight',
    'tabSize',
    'paddingTop',
    'paddingLeft',
    'paddingRight',
  ] as const
  for (const p of copy) mirror.style[p] = style[p]
  // clientWidth is the text area plus padding, without border or scrollbar.
  Object.assign(mirror.style, {
    boxSizing: 'border-box',
    border: '0',
    position: 'absolute',
    visibility: 'hidden',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
    width: `${ta.clientWidth}px`,
    top: '0',
    left: '-9999px',
  })
  mirror.textContent = ta.value.slice(0, ta.selectionStart)
  const mark = document.createElement('span')
  mark.textContent = '​'
  mirror.appendChild(mark)
  document.body.appendChild(mirror)
  const y = mark.offsetTop
  mirror.remove()
  return y - ta.scrollTop
}

export function followCaret(ta: HTMLTextAreaElement, preview: HTMLElement) {
  const els = [...preview.querySelectorAll<HTMLElement>('[data-line]')]
  if (!els.length) return
  const at = blockAt(
    els.map((e) => Number(e.dataset.line)),
    caretLine(ta.value, ta.selectionStart),
  )
  const el = els[Math.max(0, at)]!
  const top = el.getBoundingClientRect().top - preview.getBoundingClientRect().top + preview.scrollTop
  const y = Math.min(Math.max(caretY(ta), 0), preview.clientHeight - 24)
  preview.scrollTop = top - y
}
