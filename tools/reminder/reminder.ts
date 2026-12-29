import { execFileSync } from 'node:child_process'

const TIME_LIMIT_MS = 10_000

function answerOf(argv: string[]): unknown {
  const stdout = execFileSync('quaestor', [...argv, '--json'], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    timeout: TIME_LIMIT_MS,
    killSignal: 'SIGKILL',
  })

  return JSON.parse(stdout)
}

function lineOr(broken: string, line: () => string | null): string | null {
  try {
    return line()
  } catch {
    return broken
  }
}

export function remind(
  argv: string[],
  lineFor: (answer: unknown) => string | null,
  broken: string,
): void {
  const line = lineOr(broken, () => lineFor(answerOf(argv)))
  if (line === null) return

  const hookSpecificOutput = { hookEventName: 'SessionStart', additionalContext: line }
  process.stdout.write(JSON.stringify({ systemMessage: line, hookSpecificOutput }))
}
