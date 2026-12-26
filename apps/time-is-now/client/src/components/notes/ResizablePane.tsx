import { useCallback, useEffect, useRef, useState } from 'react'

export function ResizablePane({
  left,
  right,
  defaultWidth = 280,
  minWidth = 200,
  maxWidth = 420,
}: {
  left: React.ReactNode
  right: React.ReactNode
  defaultWidth?: number
  minWidth?: number
  maxWidth?: number
}) {
  const [width, setWidth] = useState(() => {
    const saved = localStorage.getItem('notes-tree-width')
    return saved ? Number(saved) : defaultWidth
  })
  const [dragging, setDragging] = useState(false)
  const startX = useRef(0)
  const startWidth = useRef(width)

  const onMouseMove = useCallback((e: MouseEvent) => {
    if (!dragging) return
    const delta = e.clientX - startX.current
    const next = Math.min(maxWidth, Math.max(minWidth, startWidth.current + delta))
    setWidth(next)
  }, [dragging, maxWidth, minWidth])

  const onMouseUp = useCallback(() => {
    setDragging(false)
  }, [])

  useEffect(() => {
    if (dragging) {
      document.addEventListener('mousemove', onMouseMove)
      document.addEventListener('mouseup', onMouseUp)
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'
    } else {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
      localStorage.setItem('notes-tree-width', String(width))
    }
    return () => {
      document.removeEventListener('mousemove', onMouseMove)
      document.removeEventListener('mouseup', onMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [dragging, onMouseMove, onMouseUp, width])

  const onMouseDown = (e: React.MouseEvent) => {
    startX.current = e.clientX
    startWidth.current = width
    setDragging(true)
  }

  return (
    <div className="flex h-[calc(100vh-64px)] w-full overflow-hidden">
      <aside style={{ width }} className="flex shrink-0 flex-col border-r border-hairline bg-surface/60">
        {left}
      </aside>
      <div
        onMouseDown={onMouseDown}
        className="group relative w-1 cursor-col-resize hover:bg-accent-500/40"
      >
        <div className="absolute inset-y-0 -left-0.5 -right-0.5" />
      </div>
      <main className="flex min-w-0 flex-1 flex-col">{right}</main>
    </div>
  )
}
