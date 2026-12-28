import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'
import { ADMIN_LIMITS, handleAdmin, partsOf, readBasic, resetAdminFails, sameSecret } from '../cloud/admin'
import type { AdminEnv } from '../cloud/admin'
import { GUARD_LIMITS, guard } from '../cloud/guard'
import type { D1Like, D1Stmt } from '../cloud/server'
import { handleChat } from '../ai/server'

/** D1 on top of PGlite (same as cloud.test.ts). */
function fakeD1(): D1Like {
  const pg = new PGlite()
  const stmt = (sql: string, values: unknown[] = []): D1Stmt => {
    let i = 0
    const text = sql.replace(/\?/g, () => `$${++i}`)
    return {
      bind: (...v) => stmt(sql, v),
      run: () => pg.query(text, values),
      first: async <T>() => ((await pg.query(text, values)).rows[0] as T) ?? null,
      all: async <T>() => ({ results: (await pg.query(text, values)).rows as T[] }),
    }
  }
  return { prepare: (sql) => stmt(sql) }
}

const SITE = 'https://merge-conflict.pages.dev'
const basic = (user: string, pass: string) =>
  'Basic ' + btoa(String.fromCharCode(...new TextEncoder().encode(`${user}:${pass}`)))

function req(
  path: string,
  o: { auth?: string; method?: string; headers?: Record<string, string>; body?: BodyInit } = {},
) {
  return new Request(SITE + path, {
    method: o.method ?? 'GET',
    headers: { 'cf-connecting-ip': '1.2.3.4', ...(o.auth ? { authorization: o.auth } : {}), ...o.headers },
    body: o.body,
  })
}

function upload(html: string, auth: string, headers: Record<string, string> = { origin: SITE }) {
  const form = new FormData()
  form.set('file', new File([html], 'answers.html', { type: 'text/html' }))
  return req('/admin/upload', { method: 'POST', auth, headers, body: form })
}

describe('/admin 답지', { timeout: 30_000 }, () => {
  let env: AdminEnv
  const good = basic('admin', 'correct-horse')
  beforeEach(() => {
    resetAdminFails()
    env = { DB: fakeD1(), admin_id: 'admin', admin_pw: 'correct-horse' }
  })

  it('비밀값이 없으면 페이지가 없는 것처럼 404', async () => {
    const res = await handleAdmin(req('/admin', { auth: good }), { DB: env.DB })
    expect(res.status).toBe(404)
  })

  it('로그인 없이는 브라우저 로그인 창 (401) 만, 답지는 안 내려간다', async () => {
    await handleAdmin(upload('<h1>비밀 답지</h1>', good), env)
    const res = await handleAdmin(req('/admin'), env)
    expect(res.status).toBe(401)
    expect(res.headers.get('www-authenticate')).toMatch(/^Basic /)
    expect(await res.text()).not.toContain('비밀 답지')
  })

  it('틀린 비밀번호는 401', async () => {
    const res = await handleAdmin(req('/admin', { auth: basic('admin', 'wrong') }), env)
    expect(res.status).toBe(401)
  })

  it('올리고 나면 로그인한 사람에게 답지를 보여 준다', async () => {
    const empty = await handleAdmin(req('/admin', { auth: good }), env)
    expect(await empty.text()).toContain('아직 올린 답지가 없어요')
    const up = await handleAdmin(upload('<h1>비밀 답지</h1>', good), env)
    expect(up.status).toBe(303)
    expect(up.headers.get('location')).toBe('/admin')
    const res = await handleAdmin(req('/admin/', { auth: good }), env)
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('<h1>비밀 답지</h1>')
  })

  it('한 줄 (2MB) 보다 큰 답지도 나눠 두었다가 그대로 보여 주고, 짧은 것으로 바꾸면 뒤가 남지 않는다', async () => {
    const show = async () => (await handleAdmin(req('/admin', { auth: good }), env)).text()
    const big = `<h1>큰 답지</h1>${'가나다라마 😀 '.repeat(120_000)}`
    expect((await handleAdmin(upload(big, good), env)).status).toBe(303)
    expect((await show()) === big).toBe(true)
    await handleAdmin(upload('<h1>짧은 답지</h1>', good), env)
    expect(await show()).toBe('<h1>짧은 답지</h1>')
  })

  it('글자 가운데를 자르지 않는다', () => {
    expect(partsOf('가😀나', 2)).toEqual(['가', '😀', '나'])
  })

  it('모든 응답에 스크립트를 막는 CSP · 캐시 금지 · 검색 제외', async () => {
    for (const res of [await handleAdmin(req('/admin'), env), await handleAdmin(req('/admin', { auth: good }), env)]) {
      expect(res.headers.get('content-security-policy')).toContain("default-src 'none'")
      expect(res.headers.get('content-security-policy')).not.toContain('script-src')
      expect(res.headers.get('cache-control')).toBe('no-store')
      expect(res.headers.get('x-robots-tag')).toContain('noindex')
    }
  })

  it('다른 사이트에서 보낸 올리기는 거절 (저장된 로그인을 빌려 쓰지 못하게)', async () => {
    const res = await handleAdmin(upload('<h1>가짜</h1>', good, { origin: 'https://evil.example' }), env)
    expect(res.status).toBe(403)
    const page = await handleAdmin(req('/admin', { auth: good }), env)
    expect(await page.text()).not.toContain('가짜')
  })

  it('Origin: null 은 브라우저가 같은 사이트라고 할 때만 받는다', async () => {
    const send = async (site?: string) =>
      (
        await handleAdmin(
          upload('<h1>답</h1>', good, { origin: 'null', ...(site ? { 'sec-fetch-site': site } : {}) }),
          env,
        )
      ).status
    expect(await send('same-origin')).toBe(303)
    expect(await send('cross-site')).toBe(403)
    expect(await send('same-site')).toBe(403)
    expect(await send()).toBe(403)
  })

  it('올리기 화면은 브라우저가 Origin 을 null 로 지우지 않게 한다', async () => {
    const res = await handleAdmin(req('/admin/upload', { auth: good }), env)
    expect(res.headers.get('referrer-policy')).toBe('same-origin')
  })

  it(`${ADMIN_LIMITS.failMax}번 틀리면 맞는 비밀번호도 잠시 막힌다`, async () => {
    for (let i = 0; i < ADMIN_LIMITS.failMax; i++)
      expect((await handleAdmin(req('/admin', { auth: basic('admin', `x${i}`) }), env)).status).toBe(401)
    expect((await handleAdmin(req('/admin', { auth: good }), env)).status).toBe(429)
    // Another address is not affected.
    const other = req('/admin', { auth: good, headers: { 'cf-connecting-ip': '5.6.7.8' } })
    expect((await handleAdmin(other, env)).status).toBe(200)
  })

  it('맞게 들어오면 틀린 횟수는 지워진다', async () => {
    for (let i = 0; i < ADMIN_LIMITS.failMax - 1; i++)
      await handleAdmin(req('/admin', { auth: basic('admin', 'x') }), env)
    expect((await handleAdmin(req('/admin', { auth: good }), env)).status).toBe(200)
    for (let i = 0; i < ADMIN_LIMITS.failMax - 1; i++)
      await handleAdmin(req('/admin', { auth: basic('admin', 'x') }), env)
    expect((await handleAdmin(req('/admin', { auth: good }), env)).status).toBe(200)
  })

  it('D1 없이도 잠금은 메모리로 동작', async () => {
    const mem: AdminEnv = { admin_id: 'admin', admin_pw: 'correct-horse' }
    for (let i = 0; i < ADMIN_LIMITS.failMax; i++) await handleAdmin(req('/admin', { auth: basic('a', 'b') }), mem)
    expect((await handleAdmin(req('/admin', { auth: good }), mem)).status).toBe(429)
  })

  it('한글 비밀번호, 콜론이 든 비밀번호도 읽는다', async () => {
    expect(readBasic(basic('관리자', '비:밀'))).toEqual({ user: '관리자', pass: '비:밀' })
    expect(readBasic('Bearer abc')).toBeNull()
    expect(readBasic('Basic !!!')).toBeNull()
    expect(await sameSecret('a', 'a')).toBe(true)
    expect(await sameSecret('a', 'b')).toBe(false)
  })

  it('다른 메서드 · 없는 경로', async () => {
    expect((await handleAdmin(req('/admin', { method: 'DELETE', auth: good }), env)).status).toBe(405)
    expect((await handleAdmin(req('/admin/etc', { auth: good }), env)).status).toBe(404)
  })
})

describe('/api 공통 보호막', () => {
  const ok = () => Promise.resolve(new Response('{"ok":true}', { headers: { 'content-type': 'application/json' } }))
  const api = (method: string, headers: Record<string, string> = {}) =>
    new Request(SITE + '/api/save', { method, headers, body: method === 'POST' ? '{}' : undefined })

  it('같은 사이트의 GET · POST 는 통과하고 보안 헤더가 붙는다', async () => {
    for (const r of [api('GET'), api('POST', { origin: SITE }), api('POST', { 'sec-fetch-site': 'same-origin' })]) {
      const res = await guard(r, ok)
      expect(res.status).toBe(200)
      expect(res.headers.get('x-content-type-options')).toBe('nosniff')
      expect(res.headers.get('content-type')).toContain('application/json')
    }
  })

  it('다른 사이트의 POST 는 403', async () => {
    expect((await guard(api('POST', { origin: 'https://evil.example' }), ok)).status).toBe(403)
    expect((await guard(api('POST', { origin: 'null' }), ok)).status).toBe(403)
    expect((await guard(api('POST', { 'sec-fetch-site': 'cross-site' }), ok)).status).toBe(403)
  })

  it('PUT · DELETE · OPTIONS 는 405', async () => {
    for (const m of ['PUT', 'DELETE', 'OPTIONS', 'PATCH']) expect((await guard(api(m), ok)).status).toBe(405)
  })

  it('너무 크다고 말하는 본문은 읽기 전에 413', async () => {
    const r = new Request(SITE + '/api/save', {
      method: 'POST',
      headers: { origin: SITE, 'content-length': String(GUARD_LIMITS.bodyBytes + 1) },
    })
    expect((await guard(r, ok)).status).toBe(413)
  })

  it('처리 중 오류는 내용 없이 500', async () => {
    const res = await guard(api('GET'), () => Promise.reject(new Error('DB password is hunter2')))
    expect(res.status).toBe(500)
    const text = await res.text()
    expect(text).toBe('{"error":"server"}')
  })

  it('채팅은 길이 표시 없이 온 큰 본문도 거절', async () => {
    const big = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode('{"x":"' + 'a'.repeat(20_000) + '"}'))
        c.close()
      },
    })
    const r = new Request(SITE + '/api/chat', { method: 'POST', body: big, duplex: 'half' } as RequestInit)
    expect((await handleChat(r, { GROQ_API_KEY: 'k' })).status).toBe(413)
  })
})
