// What may be dropped where, and which store action a drop becomes.
import { getBlock } from '../../blocks/registry'
import type { Action } from '../store/actions'
import type { FlatProject } from '../store/tree'

/** What is being dragged: a block on the workbench, or a new one. */
export type Payload =
  { kind: 'move'; id: string } | { kind: 'new'; blockType: string }

/** Where it is held: a gap inside a container, on a block, or on the bin. */
export type Drop =
  | { kind: 'slot'; parentId: string; index: number }
  | { kind: 'block'; id: string }
  | { kind: 'bin' }

export function payloadType(doc: FlatProject, payload: Payload) {
  return payload.kind === 'new'
    ? payload.blockType
    : doc.nodes[payload.id]?.type
}

// Dropping on a container's own title means "at the end of it".
function asSlot(doc: FlatProject, drop: Drop): Drop {
  if (drop.kind !== 'block') return drop
  const node = doc.nodes[drop.id]
  if (!node || getBlock(node.type)?.accepts.length === 0) return drop
  return { kind: 'slot', parentId: node.id, index: node.childIds.length }
}

function isInside(doc: FlatProject, id: string, ancestorId: string) {
  let current: string | null = id
  while (current) {
    if (current === ancestorId) return true
    current = doc.nodes[current].parentId
  }
  return false
}

/** One sentence saying why the drop is not allowed, or null when it is. */
export function dropProblem(
  doc: FlatProject,
  payload: Payload,
  target: Drop,
): string | null {
  const block = getBlock(payloadType(doc, payload) ?? '')
  if (!block) return null
  if (target.kind === 'bin') {
    return payload.kind === 'new' ? 'This block is not on the page yet.' : null
  }
  // Holding a block over itself changes nothing.
  if (
    target.kind === 'block' &&
    payload.kind === 'move' &&
    target.id === payload.id
  ) {
    return null
  }
  const drop = asSlot(doc, target)
  const parentId = drop.kind === 'slot' ? drop.parentId : null
  const hostId = parentId ?? (target.kind === 'block' ? target.id : '')
  if (payload.kind === 'move' && isInside(doc, hostId, payload.id)) {
    return 'A block cannot go inside itself.'
  }
  const host = getBlock(doc.nodes[hostId]?.type ?? '')
  if (!host) return null
  if (!host.accepts.includes(block.category)) {
    return host.accepts.length === 0
      ? `${host.name} blocks cannot hold other blocks. Try putting both in a Row.`
      : `${block.name} blocks cannot go inside a ${host.name}.`
  }
  return null
}

/** The action for letting go here, or null when nothing should happen. */
export function dropAction(
  doc: FlatProject,
  payload: Payload,
  target: Drop,
  newId: () => string,
): Action | null {
  if (dropProblem(doc, payload, target)) return null
  if (target.kind === 'bin') {
    return payload.kind === 'move' ? { type: 'delete', id: payload.id } : null
  }
  const drop = asSlot(doc, target)
  if (drop.kind !== 'slot') return null
  const { parentId, index } = drop
  if (payload.kind === 'new') {
    const { blockType } = payload
    return { type: 'add', id: newId(), blockType, parentId, index }
  }
  const node = doc.nodes[payload.id]
  if (!node?.parentId) return null
  let to = index
  if (node.parentId === parentId) {
    const from = doc.nodes[parentId].childIds.indexOf(node.id)
    // Gaps are counted with the block still in place; the store counts without.
    if (from < index) to -= 1
    if (from === to) return null
  }
  return { type: 'move', id: node.id, parentId, index: to }
}
