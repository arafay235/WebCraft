import { useEffect, useRef } from 'react'
import type { EditorMessage, FrameMessage } from '../runtime/protocol'
import { projectStore } from './store'
import { nestNode } from './store/tree'

const SEND_EVERY_MS = 50

/**
 * The learner's page in a sandboxed frame, so it can never touch the editor.
 * Sends the tree at most once per SEND_EVERY_MS and takes clicks back.
 */
export default function Preview() {
  const frame = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    let timer: number | undefined
    const send = () => {
      timer = undefined
      const { doc, selectedId } = projectStore.getState()
      const message: EditorMessage = {
        type: 'webcraft:render',
        root: nestNode(doc.nodes, doc.pages[0].rootId),
        selectedId,
      }
      // A sandboxed frame has an opaque origin, which only '*' matches.
      frame.current?.contentWindow?.postMessage(message, '*')
    }
    const schedule = () => {
      timer ??= window.setTimeout(send, SEND_EVERY_MS)
    }
    const onMessage = (event: MessageEvent<FrameMessage>) => {
      if (event.source !== frame.current?.contentWindow) return
      const { select, undo, redo } = projectStore.getState()
      const message = event.data
      if (message?.type === 'webcraft:ready') send()
      else if (message?.type === 'webcraft:select') select(message.id)
      else if (message?.type === 'webcraft:history') {
        if (message.direction === 'undo') undo()
        else redo()
      }
    }
    window.addEventListener('message', onMessage)
    const unsubscribe = projectStore.subscribe(schedule)
    // In case the frame was ready before this listener was.
    schedule()
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      unsubscribe()
    }
  }, [])

  return (
    <iframe
      ref={frame}
      className="preview-frame"
      title="Your page"
      sandbox="allow-scripts"
      src={`${import.meta.env.BASE_URL}preview.html`}
    />
  )
}
