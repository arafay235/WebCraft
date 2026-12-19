import { useEffect, useMemo, useState } from 'react'
import logo from './assets/logo.png'
import title from './assets/title.png'
import Outline from './editor/Outline'
import { projectStore, startAutosave, useProject } from './editor/store'
import { nestNode } from './editor/store/tree'
import RenderNode from './runtime/RenderNode'

export default function App() {
  const nodes = useProject((state) => state.doc.nodes)
  const rootId = useProject((state) => state.doc.pages[0].rootId)
  const canUndo = useProject((state) => state.past.length > 0)
  const canRedo = useProject((state) => state.future.length > 0)
  const root = useMemo(() => nestNode(nodes, rootId), [nodes, rootId])
  const [saveFailed, setSaveFailed] = useState(false)
  const { undo, redo } = projectStore.getState()

  useEffect(() => startAutosave((saved) => setSaveFailed(!saved)), [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return
      const key = event.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      event.preventDefault()
      const { undo, redo } = projectStore.getState()
      if (key === 'y' || event.shiftKey) redo()
      else undo()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <div className="shell">
      <header className="toolbelt">
        <img className="logo" src={logo} alt="" />
        <h1>
          <img className="title" src={title} alt="WebCraft" />
        </h1>
        {saveFailed && (
          <span className="save-warning" role="alert">
            Changes are not being saved
          </span>
        )}
        <div className="history">
          <button onClick={undo} disabled={!canUndo} title="Ctrl+Z">
            Undo
          </button>
          <button onClick={redo} disabled={!canRedo} title="Ctrl+Y">
            Redo
          </button>
        </div>
      </header>
      <aside className="panel inventory">
        <h2>Inventory</h2>
      </aside>
      <main className="panel workbench">
        <h2>Workbench</h2>
        <Outline id={rootId} />
      </main>
      <section className="panel world-view" aria-label="World view">
        <h2>World view</h2>
        <div className="page">
          <RenderNode node={root} />
        </div>
      </section>
      <section className="panel tinker">
        <h2>Tinker panel</h2>
      </section>
    </div>
  )
}
