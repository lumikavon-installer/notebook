import { createRef } from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { VirtuosoHandle } from 'react-virtuoso'
import { makeIndexedEntry } from '../../test-utils/noteListTestUtils'
import { ListView } from './NoteListViews'

const { scrollIntoView } = vi.hoisted(() => ({ scrollIntoView: vi.fn() }))

vi.mock('react-virtuoso', async () => {
  const { forwardRef, useImperativeHandle } = await import('react')
  return {
    Virtuoso: forwardRef(function MockVirtuoso(_props, ref) {
      useImperativeHandle(ref, () => ({ scrollIntoView }))
      return null
    }),
  }
})

describe('grid keyboard scrolling', () => {
  it('maps note indices to the corresponding virtual row', () => {
    const ref = createRef<VirtuosoHandle>()
    render(<ListView grid searched={Array.from({ length: 10 }, (_, i) => makeIndexedEntry(i))} query="" renderItem={() => null} virtuosoRef={ref} />)
    ref.current?.scrollIntoView({ index: 7, behavior: 'auto' })
    expect(scrollIntoView).toHaveBeenCalledWith({ index: 3, behavior: 'auto' })
  })
})
