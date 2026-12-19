import { useEffect, useState } from 'react'
import logo from './assets/logo.png'
import title from './assets/title.png'
import DragArea from './editor/dnd/DragArea'
import Palette from './editor/dnd/Palette'
import Preview from './editor/Preview'
import Workbench from './editor/Workbench'
import { projectStore, startAutosave, useProject } from './editor/store'
import { historyShortcut } from './runtime/protocol'

export default function App() {
  const canUndo = useProject((state) => state.past.length > 0)
  const canRedo = useProject((state) => state.future.length > 0)
  const [saveFailed, setSaveFailed] = useState(false)
  const { undo, redo } = projectStore.getState()

  useEffect(() => startAutosave((saved) => setSaveFailed(!saved)), [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = historyShortcut(event)
      if (!direction) return
      event.preventDefault()
      projectStore.getState()[direction]()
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
      <DragArea>
        <aside className="panel inventory">
          <h2>Inventory</h2>
          <Palette />
        </aside>
        <Workbench />
      </DragArea>
      <section className="panel world-view" aria-label="World view">
        <h2>World view</h2>
        <Preview />
      </section>
      <section className="panel tinker">
        <h2>Tinker panel</h2>
      </section>
    </div>
  )
}
