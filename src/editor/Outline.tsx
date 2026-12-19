import { getBlock, resolveProps } from '../blocks/registry'
import { projectStore, useProject } from './store'

const ADDABLE = ['Row', 'Text', 'Image']

/** A plain list of the blocks, for editing until drag and drop arrives (step 5). */
export default function Outline({ id }: { id: string }) {
  const node = useProject((state) => state.doc.nodes[id])
  const siblings = useProject((state) =>
    node.parentId ? state.doc.nodes[node.parentId].childIds : null,
  )
  const selected = useProject((state) => state.selectedId === id)
  const block = getBlock(node.type)
  if (!block) return <p role="alert">Unknown block: {node.type}</p>

  const { dispatch, select } = projectStore.getState()
  const index = siblings?.indexOf(id) ?? 0
  const move = (to: number) => {
    if (node.parentId) {
      dispatch({ type: 'move', id, parentId: node.parentId, index: to })
    }
  }

  return (
    <div className="outline-node">
      <div className="outline-row">
        <button
          className="outline-name"
          aria-pressed={selected}
          onClick={() => select(id)}
        >
          <span aria-hidden="true">{block.icon}</span> {block.name}
        </button>
        {node.type === 'Text' && (
          <input
            aria-label="Text"
            value={String(resolveProps(block, node.props).text)}
            onFocus={() => select(id)}
            onChange={(event) =>
              dispatch({
                type: 'setProp',
                id,
                name: 'text',
                value: event.target.value,
              })
            }
          />
        )}
        {siblings && (
          <span className="outline-tools">
            <button
              aria-label={`Move ${block.name} up`}
              disabled={index === 0}
              onClick={() => move(index - 1)}
            >
              ↑
            </button>
            <button
              aria-label={`Move ${block.name} down`}
              disabled={index === siblings.length - 1}
              onClick={() => move(index + 1)}
            >
              ↓
            </button>
            <button
              aria-label={`Delete ${block.name}`}
              onClick={() => dispatch({ type: 'delete', id })}
            >
              ✕
            </button>
          </span>
        )}
      </div>
      {block.accepts.length > 0 && (
        <div className="outline-children">
          {node.childIds.map((childId) => (
            <Outline key={childId} id={childId} />
          ))}
          <div className="outline-add">
            {ADDABLE.map((blockType) => (
              <button
                key={blockType}
                onClick={() =>
                  dispatch({
                    type: 'add',
                    id: crypto.randomUUID(),
                    blockType,
                    parentId: id,
                  })
                }
              >
                + {blockType}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
