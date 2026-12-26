import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import SimpleMDE from 'react-simplemde-editor'
import 'easymde/dist/easymde.min.css'
import {
  Columns2,
  Download,
  Eye,
  Maximize2,
  Minimize2,
  Pencil,
  Pin,
  Printer,
  Save,
  type LucideIcon,
} from '../../components/icons'
import { buttonPrimary } from '../ui'
import type { Note } from '../../types'

interface NoteEditorProps {
  note: Note | null
  onSave: (note: Partial<Note> & { id?: number }) => Promise<void>
  onTogglePin: (note: Note) => void
  saving: boolean
}

type ViewMode = 'edit' | 'split' | 'read'

const viewModes: { key: ViewMode; label: string; Icon: LucideIcon }[] = [
  { key: 'edit', label: 'Edit', Icon: Pencil },
  { key: 'split', label: 'Split', Icon: Columns2 },
  { key: 'read', label: 'Read', Icon: Eye },
]

function MarkdownPreview({ content }: { content: string }) {
  if (!content.trim()) {
    return (
      <div className="obsidian-preview obsidian-preview-empty">
        <p>This note is empty. Switch to Edit mode and start writing.</p>
      </div>
    )
  }

  return (
    <div className="obsidian-preview">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children, ...props }) => (
            <a
              href={href}
              target={href?.startsWith('#') ? undefined : '_blank'}
              rel={href?.startsWith('#') ? undefined : 'noreferrer'}
              {...props}
            >
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

export default function NoteEditor({ note, onSave, onTogglePin, saving }: NoteEditorProps) {
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [focusMode, setFocusMode] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('notes-view-mode')
    return saved === 'split' || saved === 'read' ? saved : 'edit'
  })
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (note) {
      setTitle(note.title)
      setContent(note.content || '')
      setDirty(false)
    } else {
      setTitle('')
      setContent('')
      setDirty(false)
    }
  }, [note?.id])

  useEffect(() => {
    localStorage.setItem('notes-view-mode', viewMode)
  }, [viewMode])

  const handleChange = (value: string) => {
    setContent(value)
    setDirty(true)
  }

  const handleSave = useCallback(async () => {
    if (!note) return
    await onSave({ id: note.id, title, content, isPinned: note.isPinned, categoryId: note.categoryId })
    setDirty(false)
  }, [note, title, content, onSave])

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (note && dirty) handleSave()
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        setViewMode((current) => (current === 'edit' ? 'split' : current === 'split' ? 'read' : 'edit'))
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setFocusMode((f) => !f)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [note, dirty, handleSave])

  const download = (format: 'txt' | 'md') => {
    if (!note) return
    const date = new Date().toISOString().split('T')[0]
    let body = ''
    let mime = 'text/plain'
    let ext = format
    if (format === 'md') {
      body = '# ' + title + '\n\n' + content + '\n'
      mime = 'text/markdown'
    } else {
      body = title + '\n' + '='.repeat(title.length) + '\n\n' + content + '\n'
    }
    const blob = new Blob([body], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = (title.replace(/[^a-z0-9]/gi, '_').toLowerCase() || 'note') + '_' + date + '.' + ext
    a.click()
    URL.revokeObjectURL(url)
  }

  const printNote = () => {
    if (!note) return
    const win = window.open('', '_blank')
    if (!win) return
    win.document.write('<!doctype html><html><head><title>' + title.replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</title><style>body{font-family:system-ui,sans-serif;max-width:900px;margin:40px auto;padding:40px;line-height:1.8;font-size:16px}h1,h2,h3{font-weight:600}strong{font-weight:700}em{font-style:italic}code{background:#f5f5f5;padding:2px 4px;border-radius:3px}blockquote{border-left:3px solid #ddd;padding-left:16px;color:#666}</style></head><body><h1>' + title.replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</h1><pre style="white-space:pre-wrap">' + content.replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</pre></body></html>')
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 300)
  }

  const options: any = useMemo(
    () => ({
      spellChecker: false,
      status: false,
      sideBySideFullscreen: false,
      toolbar: [
        'bold', 'italic', 'strikethrough', '|',
        'heading-1', 'heading-2', 'heading-3', '|',
        'unordered-list', 'ordered-list', 'quote', '|',
        'code', 'link',
      ],
      placeholder: 'Start writing…',
    }),
    [],
  )

  if (!note) {
    return (
      <div className="flex h-full flex-col items-center justify-center text-center">
        <p className="text-lg font-medium text-gray-600">Select a note or create a new one</p>
        <p className="mt-1 text-sm text-gray-600">Organize with folders for your study notes</p>
      </div>
    )
  }

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0

  return (
    <div className="flex h-full flex-col">
      {!focusMode && (
        <header className="flex flex-col border-b border-hairline">
          <div className="flex items-center justify-between gap-4 px-6 py-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <input
                ref={titleRef}
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value)
                  setDirty(true)
                }}
                className="w-full max-w-2xl bg-transparent text-lg font-semibold text-gray-600 outline-none placeholder:text-gray-600"
                placeholder="Note title..."
              />
              {dirty && <span className="shrink-0 text-xs text-amber-400">Unsaved</span>}
              {!dirty && <span className="shrink-0 text-xs text-gray-600">Saved</span>}
              <span className="hidden shrink-0 text-xs text-gray-500 sm:inline">{wordCount} words</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="mr-1 flex items-center gap-0.5 rounded-lg border border-hairline p-0.5">
                {viewModes.map(({ key, label, Icon }) => (
                  <button
                    key={key}
                    onClick={() => setViewMode(key)}
                    aria-pressed={viewMode === key}
                    className={`rounded-md px-2 py-1 transition ${
                      viewMode === key
                        ? 'bg-accent text-accent-ink'
                        : 'text-gray-500 hover:bg-hairline hover:text-gray-200'
                    }`}
                    title={`${label} mode (Ctrl+E to cycle)`}
                  >
                    <Icon size={14} />
                  </button>
                ))}
              </div>
              <button onClick={() => onTogglePin(note)} className="rounded-lg p-1.5 text-gray-600 hover:bg-hairline hover:text-gray-600" title="Toggle pin">
                <Pin size={16} className={note.isPinned ? 'fill-amber-400 text-amber-400' : ''} />
              </button>
              <button onClick={() => download('md')} className="rounded-lg p-1.5 text-gray-600 hover:bg-hairline hover:text-gray-600" title="Download as Markdown">
                <Download size={16} />
              </button>
              <button onClick={printNote} className="rounded-lg p-1.5 text-gray-600 hover:bg-hairline hover:text-gray-600" title="Print / Save as PDF">
                <Printer size={16} />
              </button>
              <button onClick={() => setFocusMode(true)} className="rounded-lg p-1.5 text-gray-600 hover:bg-hairline hover:text-gray-600" title="Focus mode (Ctrl+Shift+F)">
                <Maximize2 size={16} />
              </button>
              <button onClick={handleSave} disabled={saving || !dirty} className={`${buttonPrimary} ml-2`}>
                <Save size={14} /> {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </header>
      )}
      {focusMode && (
        <button onClick={() => setFocusMode(false)} className="fixed right-4 top-4 z-50 rounded-lg bg-surface/80 p-2 text-gray-600 backdrop-blur hover:text-gray-600" title="Exit focus mode">
          <Minimize2 size={18} />
        </button>
      )}
      <div className={'flex flex-1 overflow-hidden ' + (focusMode ? 'px-[2vw] py-4' : 'px-0 py-0')}>
        {viewMode !== 'read' && (
          <div
            className={`note-editor h-full min-w-0 ${
              viewMode === 'split' ? 'w-1/2 border-r border-hairline' : 'w-full'
            }`}
          >
            <SimpleMDE value={content} onChange={handleChange} options={options} />
          </div>
        )}
        {viewMode !== 'edit' && (
          <div
            key={note.id}
            className={`h-full min-w-0 overflow-y-auto ${viewMode === 'split' ? 'w-1/2' : 'w-full'}`}
          >
            <MarkdownPreview content={content} />
          </div>
        )}
      </div>
    </div>
  )
}
