import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react"
import {
  ChevronRight,
  ChevronLeft,
  Download,
  File,
  FilePlus,
  FileImage,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  LoaderCircle,
  FolderPlus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react"

import { createDirectory, createDocument, deleteDirectory, deleteDocument, downloadDocument, getDirectories, getDocument, getDocumentPages, getDocuments, getUploadTaskStatuses, parseDocument, updateDirectory, updateDocument, uploadDocument, type DirectoryItem, type DocumentDetails } from "@/api/chat-workspace"
import { MarkdownContent } from "@/components/markdown-content"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const PAGE_SIZE = 30

interface UploadItem {
  key: string
  name: string
  progress: number
  status: "uploading" | "parsing" | "done" | "error"
  docId?: number
  error?: string
}

interface DroppedUpload {
  file: File
  directoryId?: number
}

interface DroppedEntry {
  name: string
  isFile: boolean
  isDirectory: boolean
  file?: (success: (file: File) => void, error?: (reason: DOMException) => void) => void
  createReader?: () => { readEntries: (success: (entries: DroppedEntry[]) => void, error?: (reason: DOMException) => void) => void }
}

function getDroppedEntry(item: DataTransferItem): DroppedEntry | null {
  const legacyItem = item as DataTransferItem & { webkitGetAsEntry?: () => DroppedEntry | null }
  return legacyItem.webkitGetAsEntry?.() ?? null
}

function readEntryFile(entry: DroppedEntry) {
  return new Promise<File>((resolve, reject) => {
    if (!entry.file) return reject(new Error(`无法读取文件：${entry.name}`))
    entry.file(resolve, reject)
  })
}

async function readDirectoryEntries(entry: DroppedEntry) {
  if (!entry.createReader) throw new Error(`无法读取目录：${entry.name}`)
  const reader = entry.createReader()
  const entries: DroppedEntry[] = []
  while (true) {
    const batch = await new Promise<DroppedEntry[]>((resolve, reject) => reader.readEntries(resolve, reject))
    if (!batch.length) return entries
    entries.push(...batch)
  }
}

function filterTree(nodes: DirectoryItem[], query: string): DirectoryItem[] {
  if (!query) return nodes
  return nodes.flatMap((node) => {
    const children = filterTree(node.children ?? [], query)
    return node.name.toLocaleLowerCase().includes(query) || children.length
      ? [{ ...node, children: node.name.toLocaleLowerCase().includes(query) ? node.children : children }]
      : []
  })
}

function flattenTree(nodes: DirectoryItem[]): DirectoryItem[] {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children ?? [])])
}

function formatSize(size?: number) {
  if (!size) return "—"
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(value?: string) {
  if (!value) return "—"
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" }).format(date)
}

function FileIcon({ file }: { file: DocumentDetails }) {
  const name = (file.name || file.title || "").toLowerCase()
  if (/\.(png|jpe?g|gif|webp|svg|bmp)$/.test(name)) return <FileImage className="size-4 text-violet-500" />
  if (/\.(xlsx?|csv)$/.test(name)) return <FileSpreadsheet className="size-4 text-emerald-600" />
  if (/\.(md|txt|pdf|docx?)$/.test(name)) return <FileText className="size-4 text-sky-600" />
  return <File className="size-4 text-slate-400" />
}

function DirectoryRow({
  directory,
  depth,
  selectedId,
  expandedIds,
  forceExpanded,
  onSelect,
  onToggle,
  onContextMenu,
}: {
  directory: DirectoryItem
  depth: number
  selectedId: number | null
  expandedIds: Set<number>
  forceExpanded: boolean
  onSelect: (id: number) => void
  onToggle: (id: number) => void
  onContextMenu: (directory: DirectoryItem, event: MouseEvent<HTMLDivElement>) => void
}) {
  const hasChildren = Boolean(directory.children?.length)
  const expanded = forceExpanded || expandedIds.has(directory.id)
  return (
    <div>
      <div onContextMenu={(event) => onContextMenu(directory, event)} className={`group flex h-9 items-center rounded-lg pr-2 transition ${selectedId === directory.id ? "bg-sky-50 text-sky-900" : "text-slate-600 hover:bg-slate-50"}`} style={{ paddingLeft: `${8 + depth * 16}px` }}>
        <button onClick={() => hasChildren && onToggle(directory.id)} disabled={!hasChildren} aria-label={expanded ? "收起子目录" : "展开子目录"} className="flex size-6 shrink-0 items-center justify-center rounded text-slate-400 disabled:opacity-30"><ChevronRight className={`size-3.5 transition-transform ${expanded ? "rotate-90" : ""}`} /></button>
        <button onClick={() => onSelect(directory.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm">
          {expanded ? <FolderOpen className="size-4 shrink-0 text-amber-500" /> : <Folder className="size-4 shrink-0 text-amber-500" />}
          <span className="truncate">{directory.name}</span>
        </button>
      </div>
      {expanded && directory.children?.map((child) => <DirectoryRow key={child.id} directory={child} depth={depth + 1} selectedId={selectedId} expandedIds={expandedIds} forceExpanded={forceExpanded} onSelect={onSelect} onToggle={onToggle} onContextMenu={onContextMenu} />)}
    </div>
  )
}

export function FilesPage() {
  const [directories, setDirectories] = useState<DirectoryItem[]>([])
  const [selectedDirectory, setSelectedDirectory] = useState<number | null>(null)
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set())
  const [treeLoading, setTreeLoading] = useState(true)
  const [treeError, setTreeError] = useState("")
  const [files, setFiles] = useState<DocumentDetails[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [loadingFiles, setLoadingFiles] = useState(false)
  const [filesError, setFilesError] = useState("")
  const [search, setSearch] = useState("")
  const [treeSearch, setTreeSearch] = useState("")
  const [query, setQuery] = useState("")
  const [refreshKey, setRefreshKey] = useState(0)
  const [showCreate, setShowCreate] = useState(false)
  const [showCreateMarkdown, setShowCreateMarkdown] = useState(false)
  const [markdownParent, setMarkdownParent] = useState<DirectoryItem | null>(null)
  const [newMarkdownName, setNewMarkdownName] = useState("")
  const [creatingMarkdown, setCreatingMarkdown] = useState(false)
  const [editingMarkdown, setEditingMarkdown] = useState(false)
  const [markdownDraft, setMarkdownDraft] = useState("")
  const [savingMarkdown, setSavingMarkdown] = useState(false)
  const [newDirectoryName, setNewDirectoryName] = useState("")
  const [editingDirectory, setEditingDirectory] = useState<DirectoryItem | null>(null)
  const [renamingFile, setRenamingFile] = useState<DocumentDetails | null>(null)
  const [createParentId, setCreateParentId] = useState<number | undefined>()
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState("")
  const [directoryActionError, setDirectoryActionError] = useState("")
  const [contextMenu, setContextMenu] = useState<{ directory: DirectoryItem; x: number; y: number } | null>(null)
  const [fileContextMenu, setFileContextMenu] = useState<{ file: DocumentDetails; x: number; y: number } | null>(null)
  const [downloadError, setDownloadError] = useState("")
  const [selectedFile, setSelectedFile] = useState<DocumentDetails | null>(null)
  const [fileDetail, setFileDetail] = useState<DocumentDetails | null>(null)
  const [fileContent, setFileContent] = useState("")
  const [fileLoading, setFileLoading] = useState(false)
  const [pageLoading, setPageLoading] = useState(false)
  const [contentPage, setContentPage] = useState(1)
  const [contentPagesTotal, setContentPagesTotal] = useState(0)
  const pageContentAvailable = useRef(false)
  const [fileError, setFileError] = useState("")
  const [uploads, setUploads] = useState<UploadItem[]>([])
  const [isDraggingFiles, setIsDraggingFiles] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const loadDirectories = async () => {
    setTreeLoading(true)
    setTreeError("")
    try {
      const tree = await getDirectories()
      setDirectories(tree)
      setExpandedIds((current) => current.size ? current : new Set(tree.map((dir) => dir.id)))
    } catch (reason) {
      setTreeError(reason instanceof Error ? reason.message : "目录加载失败")
    } finally {
      setTreeLoading(false)
    }
  }

  useEffect(() => { void loadDirectories() }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setPage(1)
      setQuery(search.trim())
    }, 250)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    const controller = new AbortController()
    setLoadingFiles(true)
    setFilesError("")
    void getDocuments({ doc_dir_id: selectedDirectory ?? undefined, page, size: PAGE_SIZE, name: query || undefined }, controller.signal)
      .then((result) => {
        setFiles(result.items ?? [])
        setTotal(result.total ?? 0)
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setFilesError(reason instanceof Error ? reason.message : "文件加载失败")
      })
      .finally(() => { if (!controller.signal.aborted) setLoadingFiles(false) })
    return () => controller.abort()
  }, [selectedDirectory, page, query, refreshKey])

  useEffect(() => {
    if (!selectedFile) {
      setFileDetail(null)
      setFileContent("")
      setFileError("")
      return
    }
    const controller = new AbortController()
    setFileLoading(true)
    setFileError("")
    setFileDetail(null)
    setFileContent("")
    pageContentAvailable.current = false
    void (async () => {
      try {
        const detail = await getDocument(selectedFile.id, controller.signal)
        if (controller.signal.aborted) return
        setFileDetail(detail)
        if (!pageContentAvailable.current) setFileContent(detail.content ?? "")
      } catch (reason) {
        if (!controller.signal.aborted) setFileError(reason instanceof Error ? reason.message : "文件内容加载失败")
      } finally {
        if (!controller.signal.aborted) setFileLoading(false)
      }
    })()
    return () => controller.abort()
  }, [selectedFile])

  useEffect(() => {
    if (!selectedFile) {
      setContentPagesTotal(0)
      return
    }
    const controller = new AbortController()
    setPageLoading(true)
    void getDocumentPages(selectedFile.id, contentPage, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return
        setContentPagesTotal(result.total ?? 0)
        if (result.items?.[0]?.text) {
          pageContentAvailable.current = true
          setFileContent(result.items[0].text)
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setContentPagesTotal(0)
      })
      .finally(() => { if (!controller.signal.aborted) setPageLoading(false) })
    return () => controller.abort()
  }, [selectedFile, contentPage])

  const pendingUploadIds = uploads.filter((upload) => upload.status === "parsing" && upload.docId).map((upload) => upload.docId).join(",")

  useEffect(() => {
    if (!pendingUploadIds) return
    const pendingIds = pendingUploadIds.split(",").map(Number)
    const controller = new AbortController()
    let polling = false
    const poll = async () => {
      if (polling || controller.signal.aborted) return
      polling = true
      try {
        const result = await getUploadTaskStatuses(pendingIds, controller.signal)
        if (controller.signal.aborted) return
        const statuses = new Map(result.items.map((task) => [task.doc_id, task]))
        let completed = false
        setUploads((current) => current.map((upload) => {
          const task = upload.docId ? statuses.get(upload.docId) : undefined
          if (!task) return upload
          if (task.status === "done") { completed = true; return { ...upload, status: "done", progress: 100 } }
          if (task.status === "error") { completed = true; return { ...upload, status: "error", error: task.error_message || "文件解析失败" } }
          return { ...upload, progress: Math.max(upload.progress, Math.round((task.progress ?? 0) * 100)) }
        }))
        if (completed) setRefreshKey((key) => key + 1)
      } catch {
        // Keep polling through transient task-status errors.
      } finally {
        polling = false
      }
    }
    void poll()
    const timer = window.setInterval(() => void poll(), 2000)
    return () => { controller.abort(); window.clearInterval(timer) }
  }, [pendingUploadIds])

  const filteredTree = useMemo(() => filterTree(directories, treeSearch.trim().toLocaleLowerCase()), [directories, treeSearch])
  const directoryLookup = useMemo(() => new Map(flattenTree(directories).map((dir) => [dir.id, dir])), [directories])
  const selectedName = selectedDirectory === null ? "全部文件" : directoryLookup.get(selectedDirectory)?.name ?? "文件"
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  useEffect(() => {
    if (!contextMenu && !fileContextMenu) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setContextMenu(null)
        setFileContextMenu(null)
      }
    }
    window.addEventListener("keydown", closeOnEscape)
    return () => window.removeEventListener("keydown", closeOnEscape)
  }, [contextMenu, fileContextMenu])

  const toggleDirectory = (id: number) => setExpandedIds((current) => {
    const next = new Set(current)
    next.has(id) ? next.delete(id) : next.add(id)
    return next
  })

  const showDirectoryMenu = (directory: DirectoryItem, event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    setFileContextMenu(null)
    setContextMenu({
      directory,
      x: Math.min(event.clientX, window.innerWidth - 190),
      y: Math.min(event.clientY, window.innerHeight - 145),
    })
  }

  const showFileMenu = (file: DocumentDetails, event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault()
    setContextMenu(null)
    setFileContextMenu({
      file,
      x: Math.max(8, Math.min(event.clientX, window.innerWidth - 190)),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - 100)),
    })
  }

  const openCreateDirectory = (parentId = selectedDirectory ?? undefined) => {
    setContextMenu(null)
    setEditingDirectory(null)
    setRenamingFile(null)
    setCreateParentId(parentId)
    setNewDirectoryName("")
    setCreateError("")
    setShowCreate(true)
  }

  const openRenameDirectory = (directory: DirectoryItem) => {
    setContextMenu(null)
    setRenamingFile(null)
    setEditingDirectory(directory)
    setCreateParentId(undefined)
    setNewDirectoryName(directory.name)
    setCreateError("")
    setShowCreate(true)
  }

  const openCreateMarkdown = (directory: DirectoryItem) => {
    setContextMenu(null)
    setMarkdownParent(directory)
    setNewMarkdownName("")
    setCreateError("")
    setShowCreateMarkdown(true)
  }

  const openRenameFile = (file: DocumentDetails) => {
    setFileContextMenu(null)
    setEditingDirectory(null)
    setRenamingFile(file)
    setCreateParentId(undefined)
    setNewDirectoryName(file.title || file.name)
    setCreateError("")
    setShowCreate(true)
  }

  const removeFile = async (file: DocumentDetails) => {
    setFileContextMenu(null)
    if (!window.confirm(`确定删除文件“${file.title || file.name}”吗？`)) return
    setFilesError("")
    try {
      await deleteDocument(file.id)
      if (selectedFile?.id === file.id) setSelectedFile(null)
      setRefreshKey((key) => key + 1)
    } catch (reason) {
      setFilesError(reason instanceof Error ? reason.message : "删除文件失败")
    }
  }

  const removeDirectory = async (directory: DirectoryItem) => {
    setContextMenu(null)
    if (!window.confirm(`确定删除目录“${directory.name}”吗？`)) return
    setDirectoryActionError("")
    try {
      const deletingIds = new Set(flattenTree([directoryLookup.get(directory.id) ?? directory]).map((item) => item.id))
      await deleteDirectory(directory.id)
      if (selectedDirectory !== null && deletingIds.has(selectedDirectory)) {
        setSelectedDirectory(null)
        setSelectedFile(null)
        setPage(1)
      }
      setExpandedIds((current) => new Set([...current].filter((id) => !deletingIds.has(id))))
      await loadDirectories()
      setRefreshKey((key) => key + 1)
    } catch (reason) {
      setDirectoryActionError(reason instanceof Error ? reason.message : "删除目录失败")
    }
  }

  const queueUploads = (incoming: DroppedUpload[]) => {
    const validUploads = incoming.filter(({ file }) => file.name)
    if (!validUploads.length) return
    const batch = validUploads.map((upload) => ({ ...upload, key: `${Date.now()}-${Math.random().toString(36).slice(2)}` }))
    setUploads((current) => [...current, ...batch.map(({ file, key }) => ({ key, name: file.name, progress: 0, status: "uploading" as const }))])
    const queue = [...batch]
    const uploadWorker = async () => {
      let next: typeof batch[number] | undefined
      while ((next = queue.shift())) {
        const { file, key, directoryId } = next
        try {
          const docId = await uploadDocument(file, (progress) => {
            setUploads((current) => current.map((item) => item.key === key ? { ...item, progress } : item))
          })
          setUploads((current) => current.map((item) => item.key === key ? { ...item, status: "parsing", progress: 0, docId } : item))
          await parseDocument(docId, file.name, directoryId)
          setRefreshKey((value) => value + 1)
        } catch (reason) {
          setUploads((current) => current.map((item) => item.key === key ? { ...item, status: "error", error: reason instanceof Error ? reason.message : "上传失败" } : item))
        }
      }
    }
    void Promise.all(Array.from({ length: Math.min(3, queue.length) }, () => uploadWorker()))
  }

  const handleDroppedFiles = (fileList: FileList | File[], targetDirectoryId = selectedDirectory ?? undefined) => {
    queueUploads(Array.from(fileList).map((file) => ({ file, directoryId: targetDirectoryId })))
  }

  const handleDroppedItems = async (items: DataTransferItemList, fallbackFiles: FileList) => {
    const entries = Array.from(items).map(getDroppedEntry).filter((entry): entry is DroppedEntry => Boolean(entry))
    if (!entries.length || !entries.some((entry) => entry.isDirectory)) {
      handleDroppedFiles(fallbackFiles)
      return
    }

    const uploadsToStart: DroppedUpload[] = []
    const importEntry = async (entry: DroppedEntry, parentId?: number): Promise<void> => {
      if (entry.isFile) {
        uploadsToStart.push({ file: await readEntryFile(entry), directoryId: parentId })
        return
      }
      if (!entry.isDirectory) return
      const created = await createDirectory(entry.name, parentId)
      const children = await readDirectoryEntries(entry)
      for (const child of children) await importEntry(child, created.id)
    }

    try {
      for (const entry of entries) await importEntry(entry, selectedDirectory ?? undefined)
      await loadDirectories()
      setRefreshKey((key) => key + 1)
      queueUploads(uploadsToStart)
    } catch (reason) {
      setDirectoryActionError(reason instanceof Error ? reason.message : "导入文件夹失败")
      if (uploadsToStart.length) {
        // Preserve each imported file's parent directory if a later folder fails.
        const partialFiles = uploadsToStart
        const pending = partialFiles.map((upload) => ({ ...upload, key: `${Date.now()}-${Math.random().toString(36).slice(2)}` }))
        setUploads((current) => [...current, ...pending.map(({ file, key }) => ({ key, name: file.name, progress: 0, status: "uploading" as const }))])
        for (const upload of pending) {
          void uploadDocument(upload.file, (progress) => setUploads((current) => current.map((item) => item.key === upload.key ? { ...item, progress } : item)))
            .then(async (docId) => {
              setUploads((current) => current.map((item) => item.key === upload.key ? { ...item, docId, status: "parsing", progress: 0 } : item))
              await parseDocument(docId, upload.file.name, upload.directoryId)
              setRefreshKey((key) => key + 1)
            })
            .catch((error: unknown) => setUploads((current) => current.map((item) => item.key === upload.key ? { ...item, status: "error", error: error instanceof Error ? error.message : "上传失败" } : item)))
        }
        await loadDirectories()
      }
    }
  }

  const submitDirectory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = newDirectoryName.trim()
    if (!name || creating) return
    setCreating(true)
    setCreateError("")
    try {
      if (renamingFile) {
        await updateDocument(renamingFile.id, { title: name })
        setSelectedFile((current) => current?.id === renamingFile.id ? { ...current, title: name } : current)
        setFileDetail((current) => current?.id === renamingFile.id ? { ...current, title: name } : current)
      } else if (editingDirectory) {
        await updateDirectory(editingDirectory.id, { name, parent_id: editingDirectory.parent_id, remark: editingDirectory.remark })
      } else {
        await createDirectory(name, createParentId)
      }
      setShowCreate(false)
      setEditingDirectory(null)
      setRenamingFile(null)
      setNewDirectoryName("")
      await loadDirectories()
      setRefreshKey((key) => key + 1)
      if (!renamingFile && createParentId !== undefined) setExpandedIds((current) => new Set(current).add(createParentId))
    } catch (reason) {
      setCreateError(reason instanceof Error ? reason.message : "创建目录失败")
    } finally {
      setCreating(false)
    }
  }

  const submitMarkdownFile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const inputName = newMarkdownName.trim()
    if (!inputName || !markdownParent || creatingMarkdown) return
    const baseName = inputName.replace(/\.md$/i, "")
    const fileName = `${baseName}.md`
    setCreatingMarkdown(true)
    setCreateError("")
    try {
      const result = await createDocument({ name: fileName, title: baseName, type: "markdown", content: "", doc_dir_id: markdownParent.id })
      const createdFile: DocumentDetails = { id: result.id, name: fileName, title: baseName, type: "markdown", doc_dir_id: markdownParent.id, content: "" }
      setShowCreateMarkdown(false)
      setSelectedDirectory(markdownParent.id)
      setSelectedFile(createdFile)
      setContentPage(1)
      setEditingMarkdown(true)
      setMarkdownDraft("")
      setRefreshKey((key) => key + 1)
    } catch (reason) {
      setCreateError(reason instanceof Error ? reason.message : "创建 Markdown 文件失败")
    } finally {
      setCreatingMarkdown(false)
    }
  }

  const saveMarkdown = async () => {
    if (!fileDetail || savingMarkdown) return
    setSavingMarkdown(true)
    setFileError("")
    try {
      await updateDocument(fileDetail.id, { content: markdownDraft })
      setFileDetail((current) => current?.id === fileDetail.id ? { ...current, content: markdownDraft } : current)
      setFileContent(markdownDraft)
      setEditingMarkdown(false)
      setRefreshKey((key) => key + 1)
    } catch (reason) {
      setFileError(reason instanceof Error ? reason.message : "保存 Markdown 文件失败")
    } finally {
      setSavingMarkdown(false)
    }
  }

  return (
    <div className="flex h-[calc(100svh-68px)] min-h-0">
      <aside className="flex w-[300px] shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-100 px-4">
          <div><h1 className="text-sm font-semibold text-slate-800">目录</h1><p className="mt-0.5 text-[11px] text-slate-400">浏览知识库文件</p></div>
          <Button variant="ghost" size="icon-sm" title={selectedDirectory === null ? "新建根目录" : "在当前目录中新建子目录"} onClick={() => openCreateDirectory()}><Plus className="size-4" /></Button>
        </div>
        <label className="relative mx-3 mt-3 block"><Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" /><Input value={treeSearch} onChange={(event) => setTreeSearch(event.target.value)} placeholder="搜索目录" className="h-9 bg-slate-50 pl-9 text-xs" /></label>
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          <button onClick={() => { setSelectedDirectory(null); setSelectedFile(null); setEditingMarkdown(false); setPage(1) }} className={`mb-1 flex h-9 w-full items-center gap-2 rounded-lg px-3 text-sm transition ${selectedDirectory === null ? "bg-sky-50 font-medium text-sky-900" : "text-slate-600 hover:bg-slate-50"}`}><FolderOpen className="size-4 text-amber-500" />全部文件</button>
          {directoryActionError && <p role="alert" className="px-3 py-2 text-xs text-red-600">{directoryActionError}</p>}
          {treeLoading ? <div className="flex items-center gap-2 px-3 py-4 text-xs text-slate-400"><LoaderCircle className="size-4 animate-spin" />加载目录…</div> : treeError ? <div className="px-3 py-3 text-xs text-red-600">{treeError}<button onClick={() => void loadDirectories()} className="ml-2 underline">重试</button></div> : filteredTree.length ? filteredTree.map((directory) => <DirectoryRow key={directory.id} directory={directory} depth={0} selectedId={selectedDirectory} expandedIds={expandedIds} forceExpanded={Boolean(treeSearch.trim())} onSelect={(id) => { setSelectedDirectory(id); setSelectedFile(null); setEditingMarkdown(false); setPage(1) }} onToggle={toggleDirectory} onContextMenu={showDirectoryMenu} />) : <p className="px-3 py-4 text-xs text-slate-400">{treeSearch ? "没有匹配的目录" : "还没有目录"}</p>}
        </div>
      </aside>

      <main className={`flex min-w-0 flex-col bg-[#f8f9fb] ${selectedFile ? "w-[280px] flex-none" : "flex-1"}`}>
        <header className="flex min-h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200/80 bg-white px-6">
          <div className="min-w-0"><div className="flex items-center gap-2 text-xs text-slate-400"><span>文件</span><ChevronRight className="size-3" /><span className="truncate font-medium text-slate-700">{selectedName}</span></div></div>
          <div className="flex shrink-0 items-center gap-2"><label className="relative hidden w-56 sm:block"><Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索文件名" className="h-8 bg-slate-50 pl-9 text-xs" /></label><input ref={fileInputRef} type="file" multiple className="hidden" onChange={(event) => { if (event.currentTarget.files) handleDroppedFiles(event.currentTarget.files); event.currentTarget.value = "" }} /><Button variant="outline" size="icon-sm" title="上传文件" onClick={() => fileInputRef.current?.click()}><Upload className="size-3.5" /></Button><Button variant="outline" size="icon-sm" title="刷新" onClick={() => { void loadDirectories(); setRefreshKey((key) => key + 1) }}><RefreshCw className="size-3.5" /></Button></div>
        </header>

        <div className={`relative min-h-0 flex-1 overflow-y-auto p-5 sm:p-7 ${isDraggingFiles ? "bg-sky-50/70" : ""}`} onDragEnter={(event) => { event.preventDefault(); setIsDraggingFiles(true) }} onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "copy" }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDraggingFiles(false) }} onDrop={(event) => { event.preventDefault(); setIsDraggingFiles(false); void handleDroppedItems(event.dataTransfer.items, event.dataTransfer.files) }}>
          {uploads.length > 0 && <div className="mb-5 space-y-2">{uploads.map((upload) => <div key={upload.key} className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><File className="size-4 shrink-0 text-slate-400" /><span className="min-w-0 flex-1 truncate text-slate-700" title={upload.name}>{upload.name}</span><span className={upload.status === "error" ? "text-red-600" : "text-slate-500"}>{upload.status === "uploading" ? `上传中 ${upload.progress}%` : upload.status === "parsing" ? `解析中 ${upload.progress}%` : upload.status === "done" ? "完成" : upload.error || "失败"}</span>{upload.status === "uploading" || upload.status === "parsing" ? <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-sky-600 transition-all" style={{ width: `${upload.progress}%` }} /></div> : <button aria-label="移除上传状态" onClick={() => setUploads((current) => current.filter((item) => item.key !== upload.key))} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="size-3.5" /></button>}</div>)}</div>}
          <div className="mb-4 flex items-end justify-between"><div><h2 className="text-xl font-semibold tracking-tight text-slate-900">{selectedName}</h2><p className="mt-1 text-xs text-slate-500">{total} 个文件</p></div><span className="text-xs text-slate-400">第 {page} / {totalPages} 页</span></div>
          {filesError && <div role="alert" className="mb-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{filesError}</div>}
          {downloadError && <div role="alert" className="mb-4 rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{downloadError}</div>}
          {loadingFiles ? <div className="flex min-h-56 items-center justify-center text-sm text-slate-400"><LoaderCircle className="mr-2 size-4 animate-spin" />正在加载文件…</div> : files.length ? <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className={`${selectedFile ? "grid-cols-1" : "grid-cols-[minmax(0,1fr)_120px_110px_120px_40px]"} grid gap-4 border-b border-slate-100 bg-slate-50/70 px-4 py-3 text-[11px] font-medium text-slate-400`}><span>文件名称</span>{!selectedFile && <><span>类型</span><span>大小</span><span>修改时间</span><span /></>}</div>
            {files.map((file) => <div key={file.id} role="button" tabIndex={0} onContextMenu={(event) => showFileMenu(file, event)} onClick={() => { setSelectedFile(file); setEditingMarkdown(false); setContentPage(1) }} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedFile(file); setEditingMarkdown(false); setContentPage(1) } }} className={`grid ${selectedFile ? "grid-cols-1" : "grid-cols-[minmax(0,1fr)_120px_110px_120px_40px]"} cursor-pointer items-center gap-4 border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50/70 ${selectedFile?.id === file.id ? "bg-sky-50/70" : ""}`}>
              <div className={`flex min-w-0 items-center ${selectedFile ? "gap-2" : "gap-3"}`}><span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-50"><FileIcon file={file} /></span><div className="min-w-0"><p className="truncate text-sm font-medium text-slate-700" title={file.title || file.name}>{file.title || file.name}</p>{!selectedFile && <p className="mt-0.5 truncate text-[11px] text-slate-400">{file.name}</p>}</div></div>
              {!selectedFile && <><span className="truncate text-xs text-slate-500">{file.type || "文件"}</span><span className="text-xs text-slate-500">{formatSize(file.size)}</span><span className="text-xs text-slate-500">{formatDate(file.updated_time || file.created_time)}</span>
              <button title="下载" onClick={(event) => { event.stopPropagation(); setDownloadError(""); void downloadDocument(file.id, file.title || file.name).catch((reason: unknown) => setDownloadError(reason instanceof Error ? reason.message : "下载失败")) }} className="rounded-md p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><FileText className="size-4" /></button></>}
            </div>)}
          </div> : <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white/70 px-6 text-center"><div className="mb-3 flex size-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400"><Folder className="size-6" /></div><p className="text-sm font-medium text-slate-700">{query ? "没有找到匹配文件" : "这个目录下还没有文件"}</p><p className="mt-1 text-xs text-slate-400">上传或添加文件后会显示在这里</p></div>}
          {!loadingFiles && totalPages > 1 && <div className="mt-4 flex items-center justify-end gap-2"><Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>上一页</Button><span className="px-2 text-xs text-slate-500">{page} / {totalPages}</span><Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>下一页</Button></div>}
          {isDraggingFiles && <div className="pointer-events-none absolute inset-3 z-20 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-sky-500 bg-sky-50/95 text-center shadow-sm"><Upload className="mb-3 size-8 text-sky-600" /><p className="text-sm font-semibold text-sky-900">松开鼠标以上传文件或文件夹</p><p className="mt-1 text-xs text-sky-700">文件夹会自动创建并保留目录结构</p></div>}
        </div>
      </main>

      {selectedFile && <aside className="flex min-w-[400px] flex-1 flex-col border-l border-slate-200 bg-white">
        <header className="flex h-14 shrink-0 items-center gap-3 border-b border-slate-100 px-4"><span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-50"><FileIcon file={selectedFile} /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800" title={fileDetail?.title || selectedFile.title || selectedFile.name}>{fileDetail?.title || selectedFile.title || selectedFile.name}</p><p className="mt-0.5 truncate text-[11px] text-slate-400">{fileDetail?.type || selectedFile.type || "文件内容"}</p></div>{fileDetail?.type === "markdown" && !editingMarkdown && <button title="编辑 Markdown" aria-label="编辑 Markdown" onClick={() => { setMarkdownDraft(fileDetail.content ?? fileContent); setEditingMarkdown(true) }} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Pencil className="size-4" /></button>}{editingMarkdown && <><Button size="sm" disabled={savingMarkdown} onClick={() => void saveMarkdown()}><Save className="size-3.5" />{savingMarkdown ? "保存中" : "保存"}</Button><Button variant="outline" size="sm" disabled={savingMarkdown} onClick={() => { setEditingMarkdown(false); setMarkdownDraft("") }}>取消</Button></>}<button title="下载文件" aria-label="下载文件" onClick={() => { setDownloadError(""); void downloadDocument(selectedFile.id, selectedFile.title || selectedFile.name).catch((reason: unknown) => setDownloadError(reason instanceof Error ? reason.message : "下载失败")) }} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><Download className="size-4" /></button><button aria-label="关闭文件预览" onClick={() => { setSelectedFile(null); setEditingMarkdown(false) }} className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="size-4" /></button></header>
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {fileLoading || pageLoading ? <div className="flex h-full min-h-48 items-center justify-center text-sm text-slate-400"><LoaderCircle className="mr-2 size-4 animate-spin" />正在读取文件内容…</div>
            : fileError ? <div role="alert" className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">{fileError}</div>
              : editingMarkdown && fileDetail?.type === "markdown" ? <textarea aria-label="Markdown 文件内容" autoFocus value={markdownDraft} onChange={(event) => setMarkdownDraft(event.target.value)} spellCheck={false} className="min-h-[70vh] w-full resize-y rounded-lg border border-slate-200 bg-white p-4 font-mono text-sm leading-6 text-slate-800 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100" placeholder="# 在这里编写 Markdown 内容" />
              : fileDetail?.html || (fileDetail?.type === "html" || fileDetail?.type === "rss_article") ? <iframe title={fileDetail.title || fileDetail.name} srcDoc={fileDetail.html || fileContent} sandbox="allow-same-origin allow-popups" className="h-full min-h-[70vh] w-full rounded-lg border border-slate-200 bg-white" />
                : fileContent ? <div className="max-w-none break-words whitespace-pre-wrap text-slate-700"><MarkdownContent content={fileContent} /></div>
                  : fileDetail?.file ? <iframe title={fileDetail.title || fileDetail.name} src={`${import.meta.env.VITE_API_BASE_URL || "http://172.16.1.16:8001"}/api/v1/sys/docs/preview/${encodeURI(fileDetail.file)}`} className="h-full min-h-[70vh] w-full rounded-lg border border-slate-200 bg-white" />
                    : <div className="flex min-h-48 items-center justify-center text-sm text-slate-400">这个文件还没有可预览的内容</div>}
        </div>
        {contentPagesTotal > 1 && <footer className="flex h-12 shrink-0 items-center justify-center gap-3 border-t border-slate-100 text-xs text-slate-500"><Button variant="outline" size="sm" disabled={contentPage <= 1 || pageLoading} onClick={() => setContentPage((current) => Math.max(1, current - 1))}><ChevronLeft className="size-3.5" />上一页</Button><span>{contentPage} / {contentPagesTotal}</span><Button variant="outline" size="sm" disabled={contentPage >= contentPagesTotal || pageLoading} onClick={() => setContentPage((current) => Math.min(contentPagesTotal, current + 1))}>下一页<ChevronRight className="size-3.5" /></Button></footer>}
      </aside>}

      {contextMenu && <>
        <div className="fixed inset-0 z-[70]" onMouseDown={() => setContextMenu(null)} onContextMenu={(event) => { event.preventDefault(); setContextMenu(null) }} />
        <div role="menu" style={{ left: contextMenu.x, top: contextMenu.y }} onMouseDown={(event) => event.stopPropagation()} className="fixed z-[71] w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          <button role="menuitem" onClick={() => openRenameDirectory(contextMenu.directory)} className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"><Pencil className="size-4 text-slate-400" />重命名</button>
          <button role="menuitem" onClick={() => openCreateMarkdown(contextMenu.directory)} className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"><FilePlus className="size-4 text-slate-400" />新建 Markdown 文件</button>
          <button role="menuitem" onClick={() => openCreateDirectory(contextMenu.directory.id)} className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"><FolderPlus className="size-4 text-slate-400" />创建目录</button>
          <div className="my-1 border-t border-slate-100" />
          <button role="menuitem" onClick={() => void removeDirectory(contextMenu.directory)} className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm text-red-600 hover:bg-red-50"><Trash2 className="size-4" />删除</button>
        </div>
      </>}

      {fileContextMenu && <>
        <div className="fixed inset-0 z-[70]" onMouseDown={() => setFileContextMenu(null)} onContextMenu={(event) => { event.preventDefault(); setFileContextMenu(null) }} />
        <div role="menu" style={{ left: fileContextMenu.x, top: fileContextMenu.y }} onMouseDown={(event) => event.stopPropagation()} className="fixed z-[71] w-48 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          <button role="menuitem" onClick={() => openRenameFile(fileContextMenu.file)} className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm text-slate-700 hover:bg-slate-50"><Pencil className="size-4 text-slate-400" />重命名</button>
          <button role="menuitem" onClick={() => void removeFile(fileContextMenu.file)} className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm text-red-600 hover:bg-red-50"><Trash2 className="size-4" />删除</button>
        </div>
      </>}

      {showCreate && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) { setShowCreate(false); setEditingDirectory(null); setRenamingFile(null) } }}><form onSubmit={submitDirectory} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"><div className="mb-4 flex items-start justify-between"><div><h2 className="font-semibold text-slate-900">{renamingFile ? "重命名文件" : editingDirectory ? "重命名目录" : "新建目录"}</h2><p className="mt-1 text-xs text-slate-500">{renamingFile ? "修改文件名称" : editingDirectory ? "修改目录名称" : `位置：${createParentId === undefined ? "全部文件" : directoryLookup.get(createParentId)?.name ?? "目录"}`}</p></div><button type="button" onClick={() => { setShowCreate(false); setEditingDirectory(null); setRenamingFile(null) }} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="size-4" /></button></div><label className="block text-sm font-medium text-slate-700">{renamingFile ? "文件名称" : "目录名称"}<Input autoFocus required value={newDirectoryName} onChange={(event) => setNewDirectoryName(event.target.value)} className="mt-2" placeholder={renamingFile ? "请输入文件名称" : "请输入目录名称"} /></label>{createError && <p role="alert" className="mt-3 text-xs text-red-600">{createError}</p>}<div className="mt-5 flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => { setShowCreate(false); setEditingDirectory(null); setRenamingFile(null) }}>取消</Button><Button type="submit" disabled={creating}>{creating ? "正在保存…" : renamingFile || editingDirectory ? "保存" : "创建目录"}</Button></div></form></div>}
      {showCreateMarkdown && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCreateMarkdown(false) }}><form onSubmit={submitMarkdownFile} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"><div className="mb-4 flex items-start justify-between"><div><h2 className="font-semibold text-slate-900">新建 Markdown 文件</h2><p className="mt-1 text-xs text-slate-500">位置：{markdownParent?.name}</p></div><button type="button" onClick={() => setShowCreateMarkdown(false)} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="size-4" /></button></div><label className="block text-sm font-medium text-slate-700">文件名称<Input autoFocus required value={newMarkdownName} onChange={(event) => setNewMarkdownName(event.target.value)} className="mt-2" placeholder="例如：会议纪要" /></label><p className="mt-2 text-xs text-slate-400">将自动添加 .md 扩展名</p>{createError && <p role="alert" className="mt-3 text-xs text-red-600">{createError}</p>}<div className="mt-5 flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setShowCreateMarkdown(false)}>取消</Button><Button type="submit" disabled={creatingMarkdown}>{creatingMarkdown ? "正在创建…" : "创建并编辑"}</Button></div></form></div>}
    </div>
  )
}
