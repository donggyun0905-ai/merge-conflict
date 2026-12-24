import { ToolError } from './textTools'

/** `$((…))`: bash's whole-number arithmetic (+ - * / % ** and brackets; a name is a shell variable, 0 when unset). */
export function arith(text: string, value: (name: string) => string | undefined): number {
  const tokens = text.match(/\*\*|\d+|[A-Za-z_]\w*|\S/g) ?? []
  let at = 0
  const wrong = (): never => {
    throw new ToolError(`${text.trim()}: 구문 오류: $((…)) 안에는 정수와 + - * / % ( ) 를 적어요`)
  }
  const nonZero = (n: number) => {
    if (n === 0) throw new ToolError(`${text.trim()}: 0 으로 나누기`)
    return n
  }
  const one = (): number => {
    const t = tokens[at++]
    if (t === '-') return -one()
    if (t === '+') return one()
    if (t === '(') {
      const inner = sum()
      return tokens[at++] === ')' ? inner : wrong()
    }
    if (t && /^\d/.test(t)) return Number(t)
    if (t && /^\w/.test(t)) return Math.trunc(Number(value(t) ?? 0)) || 0
    return wrong()
  }
  const power = (): number => {
    const base = one()
    if (tokens[at] !== '**') return base
    at++
    return base ** power()
  }
  const product = (): number => {
    let left = power()
    while (['*', '/', '%'].includes(tokens[at] ?? '')) {
      const op = tokens[at++]
      const right = power()
      left = op === '*' ? left * right : op === '/' ? Math.trunc(left / nonZero(right)) : left % nonZero(right)
    }
    return left
  }
  const sum = (): number => {
    let left = product()
    while (['+', '-'].includes(tokens[at] ?? '')) left += tokens[at++] === '+' ? product() : -product()
    return left
  }
  const got = tokens.length ? sum() : 0
  return at < tokens.length ? wrong() : got
}
