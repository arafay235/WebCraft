import { useState } from 'react'
import { Bin, Block, PageEnd } from './dnd/Canvas'
import Outline from './Outline'
import { useProject } from './store'

export default function Workbench() {
  const rootId = useProject((state) => state.doc.pages[0].rootId)
  const [view, setView] = useState<'blocks' | 'outline'>('blocks')

  return (
    <main className="panel workbench">
      <div className="workbench-head">
        <h2>Workbench</h2>
        {(['blocks', 'outline'] as const).map((name) => (
          <button
            key={name}
            className="view-tab"
            aria-pressed={view === name}
            onClick={() => setView(name)}
          >
            {name === 'blocks' ? 'Blocks' : 'Outline'}
          </button>
        ))}
      </div>
      {view === 'blocks' ? (
        <>
          <Block id={rootId} />
          <PageEnd rootId={rootId} />
          <Bin />
        </>
      ) : (
        <Outline id={rootId} />
      )}
    </main>
  )
}
