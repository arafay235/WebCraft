import { useDraggable } from '@dnd-kit/react'
import { getBlock, blockTypes } from '../../blocks/registry'
import { projectStore } from '../store'
import type { Payload } from './rules'

/** Click to add to the end of the selected container, or else of the page. */
function addAtEnd(blockType: string) {
  const { doc, selectedId, dispatch, select } = projectStore.getState()
  const selected = selectedId ? doc.nodes[selectedId] : undefined
  const holds = selected && (getBlock(selected.type)?.accepts.length ?? 0) > 0
  const parentId = holds
    ? selected.id
    : (selected?.parentId ?? doc.pages[0].rootId)
  const id = crypto.randomUUID()
  dispatch({ type: 'add', id, blockType, parentId })
  select(id)
}

function Tile({ blockType }: { blockType: string }) {
  const { ref } = useDraggable({
    id: `new:${blockType}`,
    data: { payload: { kind: 'new', blockType } satisfies Payload },
  })
  const block = getBlock(blockType)!
  return (
    <button ref={ref} className="tile" onClick={() => addAtEnd(blockType)}>
      <span aria-hidden="true">{block.icon}</span> {block.name}
    </button>
  )
}

/** A first set of draggable blocks. Tabs and search arrive in step 6. */
export default function Palette() {
  return (
    <div className="palette">
      {blockTypes.map((blockType) => (
        <Tile key={blockType} blockType={blockType} />
      ))}
    </div>
  )
}
