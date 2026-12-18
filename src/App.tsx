import { sampleProject } from './editor/sampleProject'
import RenderNode from './runtime/RenderNode'

export default function App() {
  return (
    <div className="shell">
      <header className="toolbelt">WebCraft</header>
      <aside className="panel inventory">Inventory</aside>
      <main className="panel workbench">Workbench</main>
      <section className="panel world-view" aria-label="World view">
        <RenderNode node={sampleProject.pages[0].root} />
      </section>
      <section className="panel tinker">Tinker panel</section>
    </div>
  )
}
