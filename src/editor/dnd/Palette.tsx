import { useDraggable } from '@dnd-kit/react'
import { getBlock, blockTypes } from '../../blocks/registry'
import { projectStore } from '../store'
import type { Payload } from './rules'

/**
 * Click to add: into the selected container, else right after the selected
 * block, else at the end of the page.
 */
function addByClick(blockType: string) {
  const { doc, selectedId, dispatch, select } = projectStore.getState()
  const selected = selectedId ? doc.nodes[selectedId] : undefined
  const holds = selected && (getBlock(selected.type)?.accepts.length ?? 0) > 0
  let parentId = doc.pages[0].rootId
  let index: number | undefined
  if (selected && holds) parentId = selected.id
  else if (selected?.parentId) {
    parentId = selected.parentId
    index = doc.nodes[parentId].childIds.indexOf(selected.id) + 1
  }
  const id = crypto.randomUUID()
  dispatch({ type: 'add', id, blockType, parentId, index })
  select(id)
}

function Tile({ blockType }: { blockType: string }) {
  const { ref } = useDraggable({
    id: `new:${blockType}`,
    data: { payload: { kind: 'new', blockType } satisfies Payload },
  })
  const block = getBlock(blockType)!
  return (
    <button ref={ref} className="tile" onClick={() => addByClick(blockType)}>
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
      <p className="note">Drag a block onto the Workbench, or click it.</p>
    </div>
  )
}
