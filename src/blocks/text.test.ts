import { describe, expect, it } from 'vitest'
import { sampleProject } from '../editor/sampleProject'
import { applyAction } from '../editor/store/actions'
import { loadProject, STORAGE_KEY } from '../editor/store/persistence'
import { flatten } from '../editor/store/tree'
import { resolveProps } from './registry'
import { readParagraphs, safeHref, toEditorDoc } from './richText'
import { textBlock } from './text'

const content = JSON.stringify({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: [
        { type: 'text', text: 'Hi', marks: [{ type: 'bold' }] },
        {
          type: 'text',
          text: 'there',
          marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
        },
        { type: 'hardBreak' },
        { type: 'image', attrs: { src: 'x' } },
      ],
    },
    { type: 'paragraph' },
  ],
})

describe('rich text', () => {
  it('keeps formatting and drops what is not allowed', () => {
    const code = textBlock.toCode(resolveProps(textBlock, { content }), [])
    expect(code).toContain('<p><strong>Hi</strong>there<br /></p>')
    expect(code).toContain('<p><br /></p>')
    expect(code).not.toContain('javascript')
  })

  it('splits plain text on newlines and survives a round trip', () => {
    const paragraphs = readParagraphs('', 'one\ntwo')
    expect(paragraphs).toHaveLength(2)
    const saved = JSON.stringify(toEditorDoc(paragraphs))
    expect(readParagraphs(saved, '')).toEqual(paragraphs)
  })

  it('accepts only web and mail links', () => {
    expect(safeHref('https://example.com')).not.toBeNull()
    expect(safeHref('mailto:a@b.co')).not.toBeNull()
    expect(safeHref('data:text/html,x')).toBeNull()
  })
})

describe('page', () => {
  it('copies a block and everything inside it', () => {
    const doc = applyAction(flatten(sampleProject), {
      type: 'duplicate',
      id: 'n1',
      prefix: 'c-',
    })
    expect(doc.nodes.n0.childIds).toEqual(['n1', 'c-n1'])
    expect(doc.nodes['c-n1'].childIds).toEqual(['c-n2', 'c-n3'])
    expect(doc.nodes['c-n3'].parentId).toBe('c-n1')
  })

  it('wraps a page saved before the Page block', () => {
    const old = structuredClone(sampleProject)
    old.pages[0].root = old.pages[0].root.children![0]
    const storage = {
      getItem: (key: string) =>
        key === STORAGE_KEY ? JSON.stringify(old) : null,
      setItem: () => {},
    }
    const doc = loadProject(storage, sampleProject)
    const root = doc.nodes[doc.pages[0].rootId]
    expect(root.type).toBe('Page')
    expect(root.childIds).toEqual(['n1'])
  })
})
