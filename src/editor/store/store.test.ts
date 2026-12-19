import { describe, expect, it } from 'vitest'
import { sampleProject } from '../sampleProject'
import {
  BACKUP_KEY,
  loadProject,
  saveProject,
  STORAGE_KEY,
} from './persistence'
import { createProjectStore } from './projectStore'
import { flatten, nest } from './tree'

function setup() {
  let time = 0
  const store = createProjectStore(flatten(sampleProject), () => time)
  return {
    store,
    wait: (ms: number) => (time += ms),
    children: (id: string) => store.getState().doc.nodes[id].childIds,
    dispatch: store.getState().dispatch,
  }
}

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  }
}

describe('flat tree', () => {
  it('nests back into the same project', () => {
    expect(nest(flatten(sampleProject))).toEqual(sampleProject)
  })
})

describe('actions', () => {
  it('adds, moves and deletes blocks', () => {
    const { dispatch, children, store } = setup()
    dispatch({ type: 'add', id: 'r', blockType: 'Row', parentId: 'n1' })
    dispatch({ type: 'move', id: 'n3', parentId: 'r', index: 0 })
    expect(children('n1')).toEqual(['n2', 'r'])
    expect(children('r')).toEqual(['n3'])
    dispatch({ type: 'delete', id: 'r' })
    expect(Object.keys(store.getState().doc.nodes).sort()).toEqual([
      'n0',
      'n1',
      'n2',
    ])
  })

  it('ignores actions that are not allowed', () => {
    const { dispatch, store } = setup()
    dispatch({ type: 'add', id: 'r', blockType: 'Row', parentId: 'n1' })
    const before = store.getState().doc
    dispatch({ type: 'delete', id: 'n0' })
    dispatch({ type: 'add', id: 'x', blockType: 'Text', parentId: 'n3' })
    dispatch({ type: 'move', id: 'r', parentId: 'r', index: 0 })
    dispatch({ type: 'setProp', id: 'n1', name: 'gap', value: 'wide' })
    dispatch({ type: 'setProp', id: 'n3', name: 'nope', value: 'x' })
    expect(store.getState().doc).toBe(before)
  })
})

describe('undo and redo', () => {
  it('steps back and forward, and a new edit drops the redo list', () => {
    const { dispatch, children, store } = setup()
    dispatch({ type: 'delete', id: 'n3' })
    store.getState().undo()
    expect(children('n1')).toEqual(['n2', 'n3'])
    store.getState().redo()
    expect(children('n1')).toEqual(['n2'])
    store.getState().undo()
    dispatch({ type: 'delete', id: 'n2' })
    expect(store.getState().future).toEqual([])
  })

  it('merges quick typing into one step', () => {
    const { dispatch, wait, store } = setup()
    const type = (value: string) =>
      dispatch({ type: 'setProp', id: 'n3', name: 'text', value })
    type('H')
    wait(100)
    type('Hi')
    expect(store.getState().past).toHaveLength(1)
    wait(2000)
    type('Hi!')
    expect(store.getState().past).toHaveLength(2)
    store.getState().undo()
    expect(store.getState().doc.nodes.n3.props.text).toBe('Hi')
  })
})

describe('saving', () => {
  it('loads what was saved', () => {
    const storage = memoryStorage()
    const { dispatch, store } = setup()
    dispatch({ type: 'setProp', id: 'n3', name: 'text', value: 'Saved' })
    expect(saveProject(storage, store.getState().doc)).toBe(true)
    expect(loadProject(storage, sampleProject)).toEqual(store.getState().doc)
  })

  it.each(['not json', '{"version":2}'])(
    'keeps a copy of unreadable data: %s',
    (raw) => {
      const storage = memoryStorage({ [STORAGE_KEY]: raw })
      expect(loadProject(storage, sampleProject)).toEqual(
        flatten(sampleProject),
      )
      expect(storage.data.get(BACKUP_KEY)).toBe(raw)
    },
  )
})
