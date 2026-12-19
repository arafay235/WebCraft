import { useState } from 'react'
import { getBlock, resolveProps } from '../blocks/registry'
import type { PropValue } from '../types/project'
import { readImage } from './imageFile'
import RichTextEditor from './RichTextEditor'
import { projectStore, useProject } from './store'

const LABELS: Record<string, string> = {
  p: 'Paragraph',
  h1: 'Heading 1',
  h2: 'Heading 2',
  h3: 'Heading 3',
  left: 'Left',
  center: 'Centre',
  right: 'Right',
  'flex-start': 'Top',
  'flex-end': 'Bottom',
  stretch: 'Stretch',
}

type SetProp = (name: string, value: PropValue) => void

function ImageFields({ src, set }: { src: string; set: SetProp }) {
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const uploaded = src.startsWith('data:')

  const upload = async (input: HTMLInputElement) => {
    const file = input.files?.[0]
    if (!file) return
    setBusy(true)
    setProblem('')
    try {
      set('src', await readImage(file))
    } catch (error) {
      setProblem((error as Error).message)
    }
    setBusy(false)
    // So choosing the same file again still counts.
    input.value = ''
  }

  return (
    <>
      <label className="field">
        Upload from your computer
        <input
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(event) => upload(event.currentTarget)}
        />
      </label>
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      <label className="field">
        Or a picture address
        <input
          type="url"
          placeholder={uploaded ? 'Uploaded picture in use' : 'https://…'}
          value={uploaded ? '' : src}
          onChange={(event) => set('src', event.target.value)}
        />
      </label>
    </>
  )
}

function Fields({ id }: { id: string }) {
  const node = useProject((state) => state.doc.nodes[id])
  const block = getBlock(node.type)
  if (!block) return null
  const props = resolveProps(block, node.props)
  const set: SetProp = (name, value) =>
    projectStore.getState().dispatch({ type: 'setProp', id, name, value })

  return (
    <>
      {node.type === 'Text' && (
        <RichTextEditor
          content={String(props.content)}
          plain={String(props.text)}
          onChange={(value) => set('content', value)}
        />
      )}
      {node.type === 'Image' && (
        <ImageFields src={String(props.src)} set={set} />
      )}
      {Object.entries(block.props).map(([name, spec]) => {
        // These have editors of their own, above.
        if (node.type === 'Text' && name === 'text') return null
        if (name === 'src' || spec.type === 'richtext') return null
        const value = props[name]
        if (spec.type === 'color') {
          return (
            <div key={name} className="field">
              {spec.label}
              <span className="button-row">
                <input
                  type="color"
                  aria-label={spec.label}
                  value={String(value) || '#1f2430'}
                  onChange={(event) => set(name, event.target.value)}
                />
                <button disabled={!value} onClick={() => set(name, '')}>
                  Default
                </button>
              </span>
            </div>
          )
        }
        return (
          <label key={name} className="field">
            {spec.label}
            {spec.type === 'select' ? (
              <select
                value={String(value)}
                onChange={(event) => set(name, event.target.value)}
              >
                {spec.options.map((option) => (
                  <option key={option} value={option}>
                    {LABELS[option] ?? option}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={spec.type === 'number' ? 'number' : 'text'}
                min={0}
                value={String(value)}
                onChange={(event) => {
                  const typed = event.target.value
                  if (spec.type !== 'number') set(name, typed)
                  else if (Number(typed) >= 0) set(name, Number(typed))
                }}
              />
            )}
          </label>
        )
      })}
    </>
  )
}

/** Edits the selected block. Spacing and position controls arrive in step 7. */
export default function Tinker() {
  const node = useProject((state) =>
    state.selectedId ? state.doc.nodes[state.selectedId] : undefined,
  )
  const { duplicate, remove } = projectStore.getState()
  const block = node && getBlock(node.type)

  return (
    <section className="panel tinker">
      <h2>Tinker panel</h2>
      {node && block ? (
        <>
          <div className="button-row tinker-head">
            <strong>{block.name}</strong>
            {node.parentId && (
              <>
                <button onClick={() => duplicate(node.id)}>Duplicate</button>
                <button onClick={() => remove(node.id)}>Delete</button>
              </>
            )}
          </div>
          {/* A fresh set of fields for each block. */}
          <Fields key={node.id} id={node.id} />
        </>
      ) : (
        <p className="note">Click a block to change it.</p>
      )}
    </section>
  )
}
