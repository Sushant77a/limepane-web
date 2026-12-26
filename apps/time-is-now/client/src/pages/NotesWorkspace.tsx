import { useEffect, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { foldersApi, notesApi } from '../api/resources'
import { useCategories } from '../context/CategoryContext'
import { FolderPlus, Plus } from '../components/icons'
import { buttonPrimary, inputClass } from '../components/ui'
import FolderTree from '../components/notes/FolderTree'
import NoteEditor from '../components/notes/NoteEditor'
import { ResizablePane } from '../components/notes/ResizablePane'
import type { Folder, Note } from '../types'

export default function NotesWorkspace() {
  const { selectedCategoryId } = useCategories()
  const [folders, setFolders] = useState<Folder[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [selectedFolderId, setSelectedFolderId] = useState<number | null>(null)
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [creatingFolder, setCreatingFolder] = useState<{ parentId: number | null } | null>(null)
  const [folderName, setFolderName] = useState('')

  const load = async () => {
    try {
      const [folderTree, noteList] = await Promise.all([
        foldersApi.getTree(),
        notesApi.getList({ categoryId: selectedCategoryId ?? undefined }),
      ])
      setFolders(folderTree)
      setNotes(noteList)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [selectedCategoryId])

  const filteredNotes = selectedFolderId === null ? notes : notes.filter((n) => n.folderId === selectedFolderId)
  const selectedNote = notes.find((n) => n.id === selectedNoteId) || null

  const createFolder = (parentId: number | null) => {
    setCreatingFolder({ parentId })
    setFolderName('')
  }

  const submitCreateFolder = async () => {
    const name = folderName.trim()
    if (!name) return
    try {
      await foldersApi.create({ name, parentFolderId: creatingFolder?.parentId ?? null, sortOrder: 0 })
      setCreatingFolder(null)
      setFolderName('')
      await load()
    } catch (e) {
      console.error(e)
      alert((e as Error).message || 'Failed to create folder')
    }
  }

  const createNote = async (folderId: number | null) => {
    if (!selectedCategoryId) return alert('Select a category first')
    const note = await notesApi.create({
      categoryId: selectedCategoryId,
      title: 'Untitled',
      content: '',
      isPinned: false,
      tags: [],
    })
    if (folderId) {
      await notesApi.move(note.id, { folderId })
    }
    await load()
    setSelectedNoteId(note.id)
  }

  const saveNote = async (data: Partial<Note> & { id?: number }) => {
    if (!data.id) return
    setSaving(true)
    try {
      const updated = await notesApi.update(data.id, {
        categoryId: data.categoryId,
        title: data.title,
        content: data.content,
        isPinned: data.isPinned,
        tags: data.tags,
      })
      setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
    } finally {
      setSaving(false)
    }
  }

  const togglePin = async (note: Note) => {
    const updated = await notesApi.update(note.id, { ...note, isPinned: !note.isPinned })
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
  }

  const folderTreeEl = (
    <div className="flex h-full flex-col">
      <FolderTree
        folders={folders}
        selectedFolderId={selectedFolderId}
        onSelectFolder={setSelectedFolderId}
        onCreateFolder={createFolder}
        onCreateNote={createNote}
      />
      {creatingFolder && (
        <div className="border-t border-hairline p-2">
          <input
            autoFocus
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitCreateFolder()
              if (e.key === 'Escape') setCreatingFolder(null)
            }}
            className={`${inputClass} mb-1 h-7 text-xs`}
            placeholder="Folder name"
          />
          <div className="flex gap-1">
            <button onClick={submitCreateFolder} className={`${buttonPrimary} h-7 px-2 text-xs`}>Create</button>
            <button onClick={() => setCreatingFolder(null)} className="h-7 rounded-lg px-2 text-xs text-gray-600 hover:bg-hairline">Cancel</button>
          </div>
        </div>
      )}
    </div>
  )

  const editorEl = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-hairline px-4 py-2">
        <div className="flex items-center gap-2">
          <button onClick={() => createFolder(null)} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-gray-600 hover:bg-hairline hover:text-gray-600">
            <FolderPlus size={14} /> New Folder
          </button>
          <button onClick={() => createNote(selectedFolderId)} className={`${buttonPrimary} py-1 text-xs`}>
            <Plus size={14} /> New Note
          </button>
        </div>
        <span className="text-xs text-gray-600">{filteredNotes.length} notes</span>
      </div>
      <div className="flex flex-1 overflow-hidden">
        <div className="w-72 shrink-0 border-r border-hairline overflow-y-auto">
          {filteredNotes.map((note) => (
            <button
              key={note.id}
              onClick={() => setSelectedNoteId(note.id)}
              className={`w-full border-b border-hairline px-4 py-3 text-left transition ${
                selectedNoteId === note.id ? 'bg-accent-500/10' : 'hover:bg-hairline'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-medium text-gray-600">{note.title || 'Untitled'}</p>
                {note.isPinned && <span className="text-amber-400">•</span>}
              </div>
              <div className="prose prose-xs mt-1 line-clamp-2 text-xs text-gray-600">
                {note.content ? (
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{note.content}</ReactMarkdown>
                ) : (
                  'No content'
                )}
              </div>
            </button>
          ))}
          {filteredNotes.length === 0 && (
            <p className="p-4 text-center text-xs text-gray-600">No notes in this folder</p>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <NoteEditor note={selectedNote} onSave={saveNote} onTogglePin={togglePin} saving={saving} />
        </div>
      </div>
    </div>
  )

  if (loading) {
    return <div className="flex h-[calc(100vh-64px)] items-center justify-center text-sm text-gray-600">Loading...</div>
  }

  return <ResizablePane left={folderTreeEl} right={editorEl} defaultWidth={260} minWidth={220} maxWidth={340} />
}
