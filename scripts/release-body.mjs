#!/usr/bin/env node
/**
 * The GitHub release's text: the same notes the app shows for this version.
 *
 * `--generate-notes` builds from merged pull requests, and releases here are
 * committed straight to main, so every release page said nothing but a
 * changelog link while the app had real notes. This reads them from
 * `releaseNotes.ts` — the one place they are written — and keeps the link,
 * pointed at the version listed before this one.
 *
 * Run with `--experimental-strip-types`, which is what lets it import the
 * TypeScript file as it is. Prints the body; `node … > notes.md`.
 */
import { readFileSync } from 'node:fs'

const repo = 'pdcamargo/nyra'
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const { RELEASE_NOTES } = await import('../src/renderer/src/data/releaseNotes.ts')

const at = RELEASE_NOTES.findIndex((r) => r.version === version)
const notes = at === -1 ? [] : RELEASE_NOTES[at].notes
const previous = at === -1 ? undefined : RELEASE_NOTES[at + 1]?.version

// A release with nothing to say still gets its link, rather than failing the
// publish over prose.
const lines = notes.map((n) => `- ${n}`)
if (previous) {
  if (lines.length > 0) lines.push('')
  lines.push(`**Full Changelog**: https://github.com/${repo}/compare/v${previous}...v${version}`)
}
if (lines.length === 0) lines.push(`v${version}`)
process.stdout.write(lines.join('\n') + '\n')
