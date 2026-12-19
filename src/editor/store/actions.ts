import { produce } from 'immer'
import { getBlock } from '../../blocks/registry'
import type { PropValue } from '../../types/project'
import type { FlatProject } from './tree'

export type Action =
  | {
      type: 'add'
      id: string
      blockType: string
      parentId: string
      index?: number
    }
  /** `index` is the position in the new parent once the node has left the old one. */
  | { type: 'move'; id: string; parentId: string; index: number }
  | { type: 'delete'; id: string }
  /** Puts a copy right after the block. `prefix` keeps the new ids unique. */
  | { type: 'duplicate'; id: string; prefix: string }
  | { type: 'setProp'; id: string; name: string; value: PropValue }

function canHold(doc: FlatProject, parentId: string, blockType: string) {
  const parent = doc.nodes[parentId]
  const block = getBlock(blockType)
  if (!parent || !block) return false
  return getBlock(parent.type)?.accepts.includes(block.category) ?? false
}

function isInside(doc: FlatProject, id: string, ancestorId: string) {
  let current: string | null = id
  while (current) {
    if (current === ancestorId) return true
    current = doc.nodes[current].parentId
  }
  return false
}

/** Returns the same object when the action is not allowed or changes nothing. */
export function applyAction(doc: FlatProject, action: Action): FlatProject {
  return produce(doc, (draft) => {
    switch (action.type) {
      case 'add': {
        const { id, blockType, parentId } = action
        if (draft.nodes[id] || !canHold(doc, parentId, blockType)) return
        const siblings = draft.nodes[parentId].childIds
        siblings.splice(action.index ?? siblings.length, 0, id)
        draft.nodes[id] = {
          id,
          type: blockType,
          props: {},
          parentId,
          childIds: [],
        }
        return
      }
      case 'move': {
        const { id, parentId, index } = action
        const node = doc.nodes[id]
        if (!node?.parentId || !canHold(doc, parentId, node.type)) return
        if (isInside(doc, parentId, id)) return
        const from = doc.nodes[node.parentId].childIds.indexOf(id)
        if (node.parentId === parentId && from === index) return
        draft.nodes[node.parentId].childIds.splice(from, 1)
        draft.nodes[parentId].childIds.splice(index, 0, id)
        draft.nodes[id].parentId = parentId
        return
      }
      case 'delete': {
        const node = doc.nodes[action.id]
        // A page root has no parent and cannot be deleted.
        if (!node?.parentId) return
        const siblings = draft.nodes[node.parentId].childIds
        siblings.splice(siblings.indexOf(node.id), 1)
        const remove = (id: string) => {
          doc.nodes[id].childIds.forEach(remove)
          delete draft.nodes[id]
        }
        remove(node.id)
        return
      }
      case 'duplicate': {
        const node = doc.nodes[action.id]
        if (!node?.parentId || doc.nodes[action.prefix + node.id]) return
        const copy = (id: string, parentId: string): string => {
          const original = doc.nodes[id]
          const copyId = action.prefix + id
          draft.nodes[copyId] = {
            ...original,
            id: copyId,
            parentId,
            childIds: original.childIds.map((child) => copy(child, copyId)),
          }
          return copyId
        }
        const siblings = draft.nodes[node.parentId].childIds
        const at = siblings.indexOf(node.id) + 1
        siblings.splice(at, 0, copy(node.id, node.parentId))
        return
      }
      case 'setProp': {
        const node = draft.nodes[action.id]
        if (!node) return
        const spec = getBlock(node.type)?.props[action.name]
        if (!spec) return
        const expected = spec.type === 'number' ? 'number' : 'string'
        if (typeof action.value !== expected) return
        if (Number.isNaN(action.value)) return
        node.props[action.name] = action.value
      }
    }
  })
}
