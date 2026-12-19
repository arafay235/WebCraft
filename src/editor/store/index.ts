import { useStore } from 'zustand'
import { sampleProject } from '../sampleProject'
import { loadProject, saveProject } from './persistence'
import { createProjectStore, type ProjectState } from './projectStore'

const AUTOSAVE_MS = 500

// Reading `localStorage` itself throws when the browser blocks site data.
function browserStorage() {
  try {
    return window.localStorage
  } catch {
    return { getItem: () => null, setItem: blocked }
  }
}

function blocked(): never {
  throw new Error('Storage is blocked')
}

const storage = browserStorage()
export const projectStore = createProjectStore(
  loadProject(storage, sampleProject),
)

export function useProject<T>(selector: (state: ProjectState) => T): T {
  return useStore(projectStore, selector)
}

/** Saves shortly after each change, and at once when the page is closing. */
export function startAutosave(onResult: (saved: boolean) => void) {
  let timer: number | undefined
  const flush = () => {
    if (timer === undefined) return
    window.clearTimeout(timer)
    timer = undefined
    onResult(saveProject(storage, projectStore.getState().doc))
  }
  const unsubscribe = projectStore.subscribe((state, previous) => {
    if (state.doc === previous.doc) return
    window.clearTimeout(timer)
    timer = window.setTimeout(flush, AUTOSAVE_MS)
  })
  window.addEventListener('pagehide', flush)
  return () => {
    flush()
    unsubscribe()
    window.removeEventListener('pagehide', flush)
  }
}
