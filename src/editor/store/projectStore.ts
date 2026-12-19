import { createStore } from 'zustand/vanilla'
import { applyAction, type Action } from './actions'
import type { FlatProject } from './tree'

const HISTORY_LIMIT = 100
/** Edits to one prop closer together than this count as one undo step. */
const MERGE_MS = 1000

export interface ProjectState {
  doc: FlatProject
  past: FlatProject[]
  future: FlatProject[]
  /** The block picked in the editor. Not saved, and not part of undo. */
  selectedId: string | null
  select: (id: string) => void
  duplicate: (id: string) => void
  remove: (id: string) => void
  dispatch: (action: Action) => void
  undo: () => void
  redo: () => void
}

export function createProjectStore(initial: FlatProject, now = Date.now) {
  let lastEdit: { key: string; at: number } | null = null

  return createStore<ProjectState>()((set, get) => ({
    doc: initial,
    past: [],
    future: [],
    selectedId: null,
    select: (id) => set({ selectedId: id }),
    duplicate: (id) => {
      const prefix = `${crypto.randomUUID().slice(0, 8)}-`
      get().dispatch({ type: 'duplicate', id, prefix })
      if (get().doc.nodes[prefix + id]) set({ selectedId: prefix + id })
    },
    remove: (id) => get().dispatch({ type: 'delete', id }),
    dispatch: (action) => {
      const { doc, past } = get()
      const next = applyAction(doc, action)
      if (next === doc) return

      const key =
        action.type === 'setProp' ? `${action.id}/${action.name}` : null
      const at = now()
      const merge =
        key !== null && lastEdit?.key === key && at - lastEdit.at < MERGE_MS
      lastEdit = key === null ? null : { key, at }

      set({
        doc: next,
        past: merge ? past : [...past, doc].slice(-HISTORY_LIMIT),
        future: [],
      })
    },
    undo: () => {
      const { doc, past, future } = get()
      const previous = past.at(-1)
      if (!previous) return
      lastEdit = null
      set({ doc: previous, past: past.slice(0, -1), future: [doc, ...future] })
    },
    redo: () => {
      const { doc, past, future } = get()
      const [next, ...rest] = future
      if (!next) return
      lastEdit = null
      set({ doc: next, past: [...past, doc], future: rest })
    },
  }))
}
