import { useState } from 'react'
import { ChevronDown, ChevronRight, FileText, Folder as FolderIcon, FolderPlus, Plus } from '../../components/icons'
import type { Folder } from '../../types'

interface FolderTreeProps {
  folders: Folder[]
  selectedFolderId: number | null
  onSelectFolder: (id: number | null) => void
  onCreateFolder: (parentId: number | null) => void
  onCreateNote: (folderId: number | null) => void
  onDeleteFolder?: (id: number) => void
}

function TreeNode({
  folder,
  depth,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onCreateNote,
}: {
  folder: Folder
  depth: number
  selectedFolderId: number | null
  onSelectFolder: (id: number | null) => void
  onCreateFolder: (parentId: number | null) => void
  onCreateNote: (folderId: number | null) => void
}) {
  const [expanded, setExpanded] = useState(true)
  const hasChildren = folder.children && folder.children.length > 0

  return (
    <div>
      <div
        className={`group flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm transition ${
          selectedFolderId === folder.id
            ? 'bg-accent-500/15 text-accent-300'
            : 'text-gray-600 hover:bg-hairline hover:text-gray-600'
        }`}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
      >
        <button onClick={() => setExpanded(!expanded)} className="flex h-4 w-4 items-center justify-center">
          {hasChildren ? (expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />) : <span className="w-3.5" />}
        </button>
        <button onClick={() => onSelectFolder(folder.id)} className="flex flex-1 items-center gap-1.5">
          <FolderIcon size={15} className={selectedFolderId === folder.id ? 'text-accent-400' : 'text-gray-600'} />
          <span className="truncate">{folder.name}</span>
          {folder.noteCount > 0 && <span className="ml-auto text-xs text-gray-600">{folder.noteCount}</span>}
        </button>
        <div className="hidden items-center gap-0.5 group-hover:flex">
          <button onClick={() => onCreateNote(folder.id)} className="rounded p-0.5 hover:bg-hairline" title="New note in folder">
            <Plus size={13} />
          </button>
          <button onClick={() => onCreateFolder(folder.id)} className="rounded p-0.5 hover:bg-hairline" title="New subfolder">
            <FolderPlus size={13} />
          </button>
        </div>
      </div>
      {expanded &&
        hasChildren &&
        folder.children.map((child) => (
          <TreeNode
            key={child.id}
            folder={child}
            depth={depth + 1}
            selectedFolderId={selectedFolderId}
            onSelectFolder={onSelectFolder}
            onCreateFolder={onCreateFolder}
            onCreateNote={onCreateNote}
          />
        ))}
    </div>
  )
}

export default function FolderTree({
  folders,
  selectedFolderId,
  onSelectFolder,
  onCreateFolder,
  onCreateNote,
}: FolderTreeProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-hairline px-3 py-2">
        <span className="text-xs font-medium uppercase tracking-wide text-gray-600">Folders</span>
        <button onClick={() => onCreateFolder(null)} className="rounded-lg p-1 hover:bg-hairline" title="New folder">
          <FolderPlus size={15} className="text-gray-600" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-1 py-2">
        <button
          onClick={() => onSelectFolder(null)}
          className={`mb-1 flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-sm transition ${
            selectedFolderId === null ? 'bg-accent-500/15 text-accent-300' : 'text-gray-600 hover:bg-hairline hover:text-gray-600'
          }`}
        >
          <FileText size={15} className={selectedFolderId === null ? 'text-accent-400' : 'text-gray-600'} />
          <span>All Notes</span>
        </button>
        {folders.map((folder) => (
          <TreeNode
            key={folder.id}
            folder={folder}
            depth={0}
            selectedFolderId={selectedFolderId}
            onSelectFolder={onSelectFolder}
            onCreateFolder={onCreateFolder}
            onCreateNote={onCreateNote}
          />
        ))}
      </div>
    </div>
  )
}
