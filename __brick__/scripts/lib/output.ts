/** What the scripts print: plain lines on stdout, problems on stderr. */
export function say(line = ''): void {
  process.stdout.write(`${line}\n`);
}

export function warn(line: string): void {
  process.stderr.write(`${line}\n`);
}

export function fail(message: string): never {
  warn(message);
  process.exit(1);
}

export const describeError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
