import { pointerIntersection } from '@dnd-kit/collision'
import { useDraggable, useDroppable, useDragOperation } from '@dnd-kit/react'
import { Fragment } from 'react'
import { readParagraphs } from '../../blocks/richText'
import { getBlock, resolveProps } from '../../blocks/registry'
import { projectStore, useProject } from '../store'
import { dropProblem, type Drop, type Payload } from './rules'

/** A drop zone, with the state it should show while something is over it. */
function useZone(id: string, drop: Drop) {
  const { ref, isDropTarget } = useDroppable({
    id,
    data: { drop },
    // Only what is under the pointer counts, so nothing lands by surprise.
    collisionDetector: pointerIntersection,
  })
  const { source } = useDragOperation()
  const payload = source?.data.payload as Payload | undefined
  const invalid = useProject(
    (state) =>
      isDropTarget &&
      payload !== undefined &&
      dropProblem(state.doc, payload, drop) !== null,
  )
  const state = !isDropTarget ? '' : invalid ? ' is-invalid' : ' is-over'
  return { ref, state }
}

/** `before` is the block after the gap, or null for the gap at the end. */
function Gap(props: {
  parentId: string
  index: number
  before: string | null
}) {
  const { parentId, index, before } = props
  // The id must not depend on the index: indexes shift when blocks are added,
  // and two zones sharing an id for a moment leaves one of them dead.
  const { ref, state } = useZone(`slot:${parentId}:${before ?? 'end'}`, {
    kind: 'slot',
    parentId,
    index,
  })
  return <div ref={ref} className={`gap${state}`} data-slot={index} />
}

export function Block({ id }: { id: string }) {
  const node = useProject((state) => state.doc.nodes[id])
  const selected = useProject((state) => state.selectedId === id)
  const {
    ref: blockRef,
    handleRef,
    isDragSource,
  } = useDraggable({
    id: `block:${id}`,
    data: { payload: { kind: 'move', id } satisfies Payload },
    disabled: node.parentId === null,
  })
  const { ref: headRef, state: headState } = useZone(`on:${id}`, {
    kind: 'block',
    id,
  })
  const block = getBlock(node.type)
  if (!block) return <p role="alert">Unknown block: {node.type}</p>

  const { select } = projectStore.getState()
  const isContainer = block.accepts.length > 0
  const props = resolveProps(block, node.props)
  const words =
    node.type === 'Text'
      ? readParagraphs(String(props.content), String(props.text))
          .flat()
          .map((piece) => (piece === 'break' ? ' ' : piece.text))
          .join(' ')
      : ''

  return (
    <div
      ref={blockRef}
      className={`block${selected ? ' is-selected' : ''}${
        isDragSource ? ' is-dragged' : ''
      }`}
      data-block={id}
    >
      <div
        ref={(element) => {
          handleRef(element)
          headRef(element)
        }}
        className={`block-head${headState}`}
      >
        <button aria-pressed={selected} onClick={() => select(id)}>
          <span aria-hidden="true">{block.icon}</span> {block.name}
        </button>
      </div>
      {node.type === 'Text' && <p className="summary">{words}</p>}
      {node.type === 'Image' && node.props.src ? (
        <img className="thumbnail" src={String(node.props.src)} alt="" />
      ) : null}
      {isContainer && (
        <div className="slots">
          {node.childIds.map((childId, index) => (
            <Fragment key={childId}>
              <Gap parentId={id} index={index} before={childId} />
              <Block id={childId} />
            </Fragment>
          ))}
          <Gap parentId={id} index={node.childIds.length} before={null} />
        </div>
      )}
    </div>
  )
}

/** A roomy target below the page, for adding to the end of it. */
export function PageEnd({ rootId }: { rootId: string }) {
  const count = useProject((state) => state.doc.nodes[rootId].childIds.length)
  const { ref, state } = useZone('page-end', {
    kind: 'slot',
    parentId: rootId,
    index: count,
  })
  return (
    <div ref={ref} className={`page-end${state}`}>
      + Drop a block here to add it at the bottom of the page
    </div>
  )
}

export function Bin() {
  const { ref, state } = useZone('bin', { kind: 'bin' })
  // Only a block that is already on the page can be thrown away.
  const { source } = useDragOperation()
  const payload = source?.data.payload as Payload | undefined
  return (
    <div
      ref={ref}
      className={`bin${state}`}
      style={{ visibility: payload?.kind === 'move' ? 'visible' : 'hidden' }}
    >
      🗑 Drop here to delete
    </div>
  )
}
