import { spawnSync } from 'node:child_process'
import { cpSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect } from 'vitest'
import { REPO_ROOT } from '#shell/cli'
import { tempDir } from '../temp-dir/temp-dir.ts'

export function fakeQuaestor(argv: string, stdout: string, exitCode = 0): string {
  return `#!/bin/sh
[ "$*" = "${argv}" ] || exit 64
echo 'env: test' >&2
printf '%s' '${stdout}'
exit ${exitCode}
`
}

export function remind(script: string, quaestor?: string) {
  const dir = tempDir('quaestor-reminder-')
  cpSync(join(REPO_ROOT, 'tools', 'reminder'), dir, { recursive: true })
  if (quaestor !== undefined) writeFileSync(join(dir, 'quaestor'), quaestor, { mode: 0o755 })

  const { status, stdout, stderr } = spawnSync(process.execPath, [join(dir, script)], {
    cwd: dir,
    env: { PATH: dir },
    encoding: 'utf8',
  })

  return { status, stdout, stderr }
}

export const SILENT = { status: 0, stdout: '', stderr: '' }

export function expectLine(script: string, quaestor: string | undefined, line: string) {
  const { status, stdout, stderr } = remind(script, quaestor)

  const hookSpecificOutput = { hookEventName: 'SessionStart', additionalContext: line }
  expect({ status, stderr }).toEqual({ status: 0, stderr: '' })
  expect(JSON.parse(stdout)).toEqual({ systemMessage: line, hookSpecificOutput })
}
