// Messages between the editor and the sandboxed preview frame.
import type { Node } from '../types/project'

export type EditorMessage = {
  type: 'webcraft:render'
  root: Node
  selectedId: string | null
}

export type FrameMessage =
  | { type: 'webcraft:ready' }
  | { type: 'webcraft:select'; id: string }
  | { type: 'webcraft:history'; direction: 'undo' | 'redo' }

/** The undo or redo a key press asks for, if any. */
export function historyShortcut(event: {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
}): 'undo' | 'redo' | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null
  const key = event.key.toLowerCase()
  if (key === 'y') return 'redo'
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo'
  return null
}
