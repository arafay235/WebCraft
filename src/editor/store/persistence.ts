import type { Node, Project } from '../../types/project'
import { flatten, nest, type FlatProject } from './tree'

export const STORAGE_KEY = 'webcraft.project'
export const BACKUP_KEY = 'webcraft.project.unreadable'

type Store = Pick<Storage, 'getItem' | 'setItem'>

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNode(value: unknown, ids: Set<string>): value is Node {
  if (!isObject(value)) return false
  const { id, type, props, children } = value
  if (typeof id !== 'string' || ids.has(id)) return false
  ids.add(id)
  if (typeof type !== 'string' || !isObject(props)) return false
  if (children === undefined) return true
  return Array.isArray(children) && children.every((c) => isNode(c, ids))
}

// A basic shape check. Full schema validation arrives with import (step 10).
function isProject(value: unknown): value is Project {
  if (!isObject(value) || value.version !== 1) return false
  if (typeof value.name !== 'string' || !Array.isArray(value.state))
    return false
  const ids = new Set<string>()
  return (
    Array.isArray(value.pages) &&
    value.pages.length > 0 &&
    value.pages.every(
      (page) =>
        isObject(page) && typeof page.id === 'string' && isNode(page.root, ids),
    )
  )
}

// Pages saved before the Page block had a single block as their root.
function withPageRoots(project: Project): Project {
  return {
    ...project,
    pages: project.pages.map((page) => {
      if (page.root.type === 'Page') return page
      const id = `${page.id}-page`
      const root = { id, type: 'Page', props: {}, children: [page.root] }
      return { ...page, root }
    }),
  }
}

export function loadProject(storage: Store, fallback: Project): FlatProject {
  let raw: string | null = null
  try {
    raw = storage.getItem(STORAGE_KEY)
    if (raw !== null) {
      const saved: unknown = JSON.parse(raw)
      if (isProject(saved)) return flatten(withPageRoots(saved))
    }
  } catch {
    // Unreadable storage falls through to the backup below.
  }
  // Keep what could not be read, so autosave does not destroy it.
  if (raw !== null) {
    try {
      storage.setItem(BACKUP_KEY, raw)
    } catch {
      // Storage is full or blocked: nothing more to do.
    }
  }
  return flatten(fallback)
}

/** Returns false when the browser refused to store it. */
export function saveProject(storage: Store, doc: FlatProject): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(nest(doc)))
    return true
  } catch {
    return false
  }
}
