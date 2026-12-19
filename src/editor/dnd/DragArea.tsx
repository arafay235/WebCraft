import {
  DragDropProvider,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDragOperation,
} from '@dnd-kit/react'
import { PointerActivationConstraints } from '@dnd-kit/dom'
import type { ReactNode } from 'react'
import { getBlock } from '../../blocks/registry'
import { projectStore, useProject } from '../store'
import {
  dropAction,
  dropProblem,
  payloadType,
  type Drop,
  type Payload,
} from './rules'

// A small movement starts a drag, so a plain click still selects.
const sensors = [
  PointerSensor.configure({
    activationConstraints: (event) =>
      event.pointerType === 'touch'
        ? [new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })]
        : [new PointerActivationConstraints.Distance({ value: 5 })],
  }),
  KeyboardSensor,
]

/** What follows the pointer, with the reason when it cannot be dropped. */
function Ghost() {
  const { source, target } = useDragOperation()
  const payload = source?.data.payload as Payload | undefined
  const drop = target?.data.drop as Drop | undefined
  const doc = useProject((state) => state.doc)
  if (!payload) return null
  const block = getBlock(payloadType(doc, payload) ?? '')
  const problem = drop ? dropProblem(doc, payload, drop) : null
  return (
    <div className="ghost">
      <span className="ghost-name">
        {block?.icon} {block?.name}
      </span>
      {problem && (
        <span className="hint" role="alert">
          {problem}
        </span>
      )}
    </div>
  )
}

export default function DragArea({ children }: { children: ReactNode }) {
  return (
    <DragDropProvider
      sensors={sensors}
      onDragEnd={({ operation, canceled }) => {
        const payload = operation.source?.data.payload as Payload | undefined
        const drop = operation.target?.data.drop as Drop | undefined
        if (canceled || !payload || !drop) return
        const { doc, dispatch, select } = projectStore.getState()
        const action = dropAction(doc, payload, drop, () => crypto.randomUUID())
        if (!action) return
        dispatch(action)
        if (action.type !== 'delete') select(action.id)
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        <Ghost />
      </DragOverlay>
    </DragDropProvider>
  )
}
