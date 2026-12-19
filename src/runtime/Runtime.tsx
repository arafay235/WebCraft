import { useEffect, useState } from 'react'
import {
  historyShortcut,
  type EditorMessage,
  type FrameMessage,
} from './protocol'
import RenderNode from './RenderNode'

// The frame has no origin of its own, so it cannot name the editor's.
function send(message: FrameMessage) {
  window.parent.postMessage(message, '*')
}

/** The learner's page. It only draws what the editor sends. */
export default function Runtime() {
  const [page, setPage] = useState<EditorMessage | null>(null)

  useEffect(() => {
    const onMessage = (event: MessageEvent<EditorMessage>) => {
      if (event.source !== window.parent) return
      if (event.data?.type === 'webcraft:render') setPage(event.data)
    }
    // A click selects the block instead of acting on the page.
    const onClick = (event: MouseEvent) => {
      event.preventDefault()
      const block = (event.target as Element).closest('[data-node-id]')
      const id = block?.getAttribute('data-node-id')
      if (id) send({ type: 'webcraft:select', id })
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = historyShortcut(event)
      if (!direction) return
      event.preventDefault()
      send({ type: 'webcraft:history', direction })
    }
    window.addEventListener('message', onMessage)
    window.addEventListener('click', onClick, true)
    window.addEventListener('keydown', onKeyDown)
    send({ type: 'webcraft:ready' })
    return () => {
      window.removeEventListener('message', onMessage)
      window.removeEventListener('click', onClick, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  return page && <RenderNode node={page.root} selectedId={page.selectedId} />
}
