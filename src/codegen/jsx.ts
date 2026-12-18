// Helpers that keep user text from breaking the generated JSX.

export function jsxText(value: string): string {
  const needsExpression = value !== value.trim() || /[{}<>&\r\n]/.test(value)
  return needsExpression ? `{${JSON.stringify(value)}}` : value
}

export function jsxAttribute(value: string): string {
  return /["\\&\r\n]/.test(value) ? `{${JSON.stringify(value)}}` : `"${value}"`
}

export function indent(code: string): string {
  return code.replace(/^/gm, '  ')
}
