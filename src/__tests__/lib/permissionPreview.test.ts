import { describe, expect, it } from 'vitest'
import { denialPreamble, diffPreview, permissionHeadline, permissionKey } from '@renderer/lib/permissionPreview'

const key = (k: string, mods: Partial<KeyboardEvent> = {}): Parameters<typeof permissionKey>[0] => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  repeat: false,
  ...mods
})

describe('diffPreview', () => {
  it('counts what changed and numbers each line on its own side', () => {
    const p = diffPreview('a\nb\nc\n', 'a\nB\nc\nd\n')
    expect(p.added).toBe(2)
    expect(p.removed).toBe(1)
    expect(p.lines.map((l) => [l.kind, l.num, l.text])).toEqual([
      ['hunk', null, '@@ −1,3 +1,4 @@'],
      ['ctx', 1, 'a'],
      ['del', 2, 'b'],
      ['add', 2, 'B'],
      ['ctx', 3, 'c'],
      ['add', 4, 'd']
    ])
  })

  it('stops at the limit and says how long the whole diff was', () => {
    const many = Array.from({ length: 40 }, (_, i) => `line ${i}`).join('\n') + '\n'
    const p = diffPreview('', many, 12)
    expect(p.lines).toHaveLength(12)
    expect(p.total).toBe(41)
    expect(p.added).toBe(40)
  })
})

describe('permissionHeadline', () => {
  it('names what will happen', () => {
    expect(permissionHeadline('Edit', null)).toBe('Allow this edit?')
    expect(permissionHeadline('Write', { filePath: 'a', original: '', modified: 'x', isNewFile: true })).toBe('Create this file?')
    expect(permissionHeadline('Write', { filePath: 'a', original: 'y', modified: 'x', isNewFile: false })).toBe('Replace this file?')
    expect(permissionHeadline('Bash', null)).toBe('Run this command?')
    expect(permissionHeadline('mcp__nyra-browser__browser_click', null)).toBe('Allow browser_click?')
  })
})

describe('permissionKey', () => {
  const empty = { composerEmpty: true, canAllowAll: true }

  it('answers Enter, Escape and mod+Enter with the composer empty', () => {
    expect(permissionKey(key('Enter'), empty)).toBe('allow')
    expect(permissionKey(key('Escape'), empty)).toBe('deny')
    expect(permissionKey(key('Enter', { metaKey: true }), empty)).toBe('allow-all')
    expect(permissionKey(key('Enter', { ctrlKey: true }), empty)).toBe('allow-all')
  })

  it('leaves the keys alone once a note is typed, so Enter sends it', () => {
    const typed = { composerEmpty: false, canAllowAll: true }
    expect(permissionKey(key('Enter'), typed)).toBeNull()
    expect(permissionKey(key('Escape'), typed)).toBeNull()
  })

  it('ignores held keys, Shift+Enter, and allow-all with one prompt', () => {
    expect(permissionKey(key('Enter', { repeat: true }), empty)).toBeNull()
    expect(permissionKey(key('Enter', { shiftKey: true }), empty)).toBeNull()
    expect(permissionKey(key('Enter', { metaKey: true }), { composerEmpty: true, canAllowAll: false })).toBeNull()
  })
})

describe('denialPreamble', () => {
  it('says a denied edit left the file as it was', () => {
    expect(denialPreamble({ tool_name: 'Edit', input: { file_path: '/repo/src/a.ts' } })).toBe(
      'I said no to that change to a.ts, so the file is as it was before it.'
    )
  })

  it('names any other tool', () => {
    expect(denialPreamble({ tool_name: 'Bash', input: { command: 'rm -rf build' } })).toBe('I said no to that Bash call.')
  })
})
