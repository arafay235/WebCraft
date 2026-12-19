import { describe, expect, it } from 'vitest'
import { sampleProject } from '../sampleProject'
import { applyAction } from '../store/actions'
import { flatten, type FlatProject } from '../store/tree'
import { dropAction, dropProblem, type Drop, type Payload } from './rules'

// n1 (Row) holds n2 (Image) and n3 (Text).
const doc = flatten(sampleProject)

function drop(start: FlatProject, payload: Payload, target: Drop) {
  const action = dropAction(start, payload, target, () => 'new')
  return action ? applyAction(start, action) : start
}

const slot = (parentId: string, index: number): Drop => ({
  kind: 'slot',
  parentId,
  index,
})

describe('drop rules', () => {
  it('reorders using gap positions', () => {
    const image: Payload = { kind: 'move', id: 'n2' }
    expect(drop(doc, image, slot('n1', 2)).nodes.n1.childIds).toEqual([
      'n3',
      'n2',
    ])
    // The gaps on either side of a block leave it where it is.
    expect(drop(doc, image, slot('n1', 0))).toBe(doc)
    expect(drop(doc, image, slot('n1', 1))).toBe(doc)
  })

  it('nests three levels deep', () => {
    let next = drop(
      doc,
      { kind: 'new', blockType: 'Row' },
      { kind: 'block', id: 'n1' },
    )
    next = applyAction(next, {
      type: 'add',
      id: 'inner',
      blockType: 'Row',
      parentId: 'new',
    })
    next = drop(next, { kind: 'move', id: 'n3' }, slot('inner', 0))
    expect(next.nodes.inner.childIds).toEqual(['n3'])
    expect(next.nodes.new.childIds).toEqual(['inner'])
  })

  it('explains drops that are not allowed', () => {
    const image: Payload = { kind: 'move', id: 'n2' }
    expect(dropProblem(doc, image, { kind: 'block', id: 'n3' })).toMatch(
      'Text blocks cannot hold other blocks',
    )
    const nested = applyAction(doc, {
      type: 'add',
      id: 'r',
      blockType: 'Row',
      parentId: 'n1',
    })
    expect(dropProblem(nested, { kind: 'move', id: 'r' }, slot('r', 0))).toBe(
      'A block cannot go inside itself.',
    )
    expect(
      dropProblem(doc, { kind: 'new', blockType: 'Text' }, { kind: 'bin' }),
    ).not.toBeNull()
  })

  it('deletes on the bin', () => {
    const next = drop(doc, { kind: 'move', id: 'n3' }, { kind: 'bin' })
    expect(next.nodes.n3).toBeUndefined()
  })
})
