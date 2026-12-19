import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { sampleProject } from '../editor/sampleProject'
import { historyShortcut } from './protocol'
import RenderNode from './RenderNode'

describe('RenderNode', () => {
  it('tags each block element and marks the selected one', () => {
    const html = renderToStaticMarkup(
      <RenderNode node={sampleProject.pages[0].root} selectedId="n3" />,
    )
    expect(html).toContain('data-node-id="n1"')
    expect(html).toContain('<p data-node-id="n3" data-selected="true">')
    expect(html.match(/data-selected/g)).toHaveLength(1)
  })
})

describe('historyShortcut', () => {
  const press = (key: string, extra = {}) =>
    historyShortcut({
      key,
      ctrlKey: true,
      metaKey: false,
      altKey: false,
      shiftKey: false,
      ...extra,
    })

  it('reads the undo and redo keys', () => {
    expect(press('z')).toBe('undo')
    expect(press('Z', { shiftKey: true })).toBe('redo')
    expect(press('y')).toBe('redo')
    expect(press('z', { ctrlKey: false })).toBeNull()
    expect(press('a')).toBeNull()
  })
})
