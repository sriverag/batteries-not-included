import { lstatSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

function unwrap(node: ts.Expression): ts.Expression {
  while (ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node)
      || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isSatisfiesExpression(node)) {
    node = node.expression
  }
  return node
}

function directMethod(call: ts.CallExpression) {
  const target = unwrap(call.expression)
  if (!ts.isPropertyAccessExpression(target) && !ts.isElementAccessExpression(target)) return
  const owner = unwrap(target.expression)
  if (!ts.isIdentifier(owner) || owner.text !== 'console') return
  if (ts.isPropertyAccessExpression(target)) return target.name.text
  const key = unwrap(target.argumentExpression)
  if (ts.isStringLiteralLike(key)) return key.text
}

// Syntactic check of direct calls. No alias resolution, Git diff or source output.
export function findLogs(path: string, text: string) {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.Latest)
  const findings: { line: number; method: string }[] = []
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const method = directMethod(node)
      if (method && ['log', 'info', 'warn'].includes(method)) {
        const line = file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1
        findings.push({ line, method })
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return findings
}

export function checkLogs(paths: string[], report: (line: string) => void) {
  const scanned = new Set<string>()
  let findings = 0
  let failed = false
  function scan(path: string) {
    try {
      const stat = lstatSync(path)
      if (stat.isDirectory()) {
        for (const entry of readdirSync(path, { withFileTypes: true })) {
          if (entry.isSymbolicLink() || ['.git', 'node_modules', 'dist', 'build'].includes(entry.name)) continue
          scan(join(path, entry.name))
        }
      } else if (stat.isFile() && /\.[jt]sx?$/i.test(path) && !scanned.has(resolve(path))) {
        const hits = findLogs(path, readFileSync(path, 'utf8'))
        scanned.add(resolve(path))
        for (const { line, method } of hits) {
          report(path + ':' + line + ' · Disturbing the console · Remove console.' + method)
          findings++
        }
      }
    } catch {
      failed = true
      report('Could not scan ' + path)
    }
  }
  for (const path of paths.length ? paths : ['src']) scan(path)
  if (!scanned.size) report('No TS, TSX, JS or JSX files scanned.')
  if (failed || !scanned.size) return 2
  report(scanned.size + ' file(s) scanned, ' + findings + ' direct console call(s) flagged.')
  return findings ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = checkLogs(process.argv.slice(2), line => process.stdout.write(line + '\n'))
}
