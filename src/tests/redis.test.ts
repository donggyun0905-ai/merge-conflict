import { beforeEach, describe, expect, it } from 'vitest'
import { isAttempt } from '../game/help'
import { appsFor } from '../os/windows'
import { REDIS_DUMP, formatReply, runLine, splitArgs, withRedis } from '../redis/cli'
import { E, Redis, SUPPORTED, globToRegExp, newSession, redisReadOnly } from '../redis/engine'
import type { Session } from '../redis/engine'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/**
 * The simulator against the real server: each expectation is what Redis 7 answers
 * (redis.io command pages), printed the way redis-cli prints it.
 */

let now = 1_700_000_000_000
let r: Redis
let s: Session
beforeEach(() => {
  now = 1_700_000_000_000
  r = new Redis(() => now)
  s = newSession()
})
/** Run a line and get redis-cli's output. */
const cli = (line: string, session = s) => formatReply(r.run(splitArgs(line)!, session)).join('\n')

describe('redis-cli 입력과 출력', () => {
  it('따옴표와 이스케이프', () => {
    expect(splitArgs('SET "my key" \'it is\'')).toEqual(['SET', 'my key', 'it is'])
    expect(splitArgs('SET k "a\\nb\\x41"')).toEqual(['SET', 'k', 'a\nbA'])
    expect(splitArgs('SET k ""')).toEqual(['SET', 'k', ''])
    expect(splitArgs('SET k "open')).toBeNull()
  })

  it('응답 모양', () => {
    expect(cli('PING')).toBe('PONG')
    expect(cli('SET a 1')).toBe('OK')
    expect(cli('GET a')).toBe('"1"')
    expect(cli('GET nope')).toBe('(nil)')
    expect(cli('INCR a')).toBe('(integer) 2')
    expect(cli('KEYS zzz*')).toBe('(empty array)')
    expect(cli('SET q "say \\"hi\\""')).toBe('OK')
    expect(cli('GET q')).toBe('"say \\"hi\\""')
    expect(cli('FOO bar')).toBe("(error) ERR unknown command 'FOO', with args beginning with: 'bar' ")
    expect(cli('GET')).toBe("(error) ERR wrong number of arguments for 'get' command")
  })

  it('중첩 배열은 redis-cli 처럼 들여 쓴다', () => {
    cli('XADD s 1-1 a 1')
    expect(cli('XRANGE s - +')).toBe(['1) 1) "1-1"', '   2) 1) "a"', '      2) "1"'].join('\n'))
    for (let i = 0; i < 10; i++) cli(`RPUSH l ${i}`)
    expect(cli('LRANGE l 0 -1').split('\n')[0]).toBe(' 1) "0"')
    expect(cli('LRANGE l 0 -1').split('\n')[9]).toBe('10) "9"')
  })
})

describe('문자열', () => {
  it('SET 옵션: NX · XX · GET · EX · KEEPTTL', () => {
    expect(cli('SET k v NX')).toBe('OK')
    expect(cli('SET k w NX')).toBe('(nil)')
    expect(cli('SET n v XX')).toBe('(nil)')
    expect(cli('SET k w GET')).toBe('"v"')
    expect(cli('SET k x EX 10')).toBe('OK')
    expect(cli('TTL k')).toBe('(integer) 10')
    expect(cli('SET k y KEEPTTL')).toBe('OK')
    expect(cli('TTL k')).toBe('(integer) 10')
    expect(cli('SET k z')).toBe('OK')
    expect(cli('TTL k')).toBe('(integer) -1')
    expect(cli('SET k z NX XX')).toBe(`(error) ${E.syntax}`)
    expect(cli('SET k z EX 0')).toBe("(error) ERR invalid expire time in 'set' command")
    expect(cli('SET k z EX ten')).toBe(`(error) ${E.notInt}`)
  })

  it('숫자: INCR · INCRBY · INCRBYFLOAT, 숫자가 아니면 오류', () => {
    expect(cli('INCRBY c 5')).toBe('(integer) 5')
    expect(cli('DECR c')).toBe('(integer) 4')
    expect(cli('INCRBYFLOAT c 0.1')).toBe('"4.1"')
    expect(cli('INCRBYFLOAT f 10.5')).toBe('"10.5"')
    expect(cli('INCRBYFLOAT f -5')).toBe('"5.5"')
    expect(cli('INCRBYFLOAT f 4.5')).toBe('"10"')
    cli('SET word hello')
    expect(cli('INCR word')).toBe(`(error) ${E.notInt}`)
    expect(cli('INCRBYFLOAT word 1')).toBe(`(error) ${E.notFloat}`)
  })

  it('MSET · MGET · APPEND · STRLEN · GETRANGE · GETDEL · SETNX', () => {
    expect(cli('MSET a 1 b 2')).toBe('OK')
    cli('LPUSH l x')
    expect(cli('MGET a b nope l')).toBe('1) "1"\n2) "2"\n3) (nil)\n4) (nil)')
    expect(cli('APPEND a 23')).toBe('(integer) 3')
    expect(cli('STRLEN a')).toBe('(integer) 3')
    cli('SET h "This is a string"')
    expect(cli('GETRANGE h 0 3')).toBe('"This"')
    expect(cli('GETRANGE h -3 -1')).toBe('"ing"')
    expect(cli('GETDEL a')).toBe('"123"')
    expect(cli('EXISTS a')).toBe('(integer) 0')
    expect(cli('SETNX b 9')).toBe('(integer) 0')
    expect(cli('STRLEN 한글')).toBe('(integer) 0')
    cli('SET 한글 가나')
    expect(cli('STRLEN 한글')).toBe('(integer) 6')
  })

  it('다른 자료형에 쓰면 WRONGTYPE', () => {
    cli('LPUSH l a')
    expect(cli('GET l')).toBe(`(error) ${E.wrongType}`)
    expect(cli('HSET l f v')).toBe(`(error) ${E.wrongType}`)
    expect(cli('SET l x')).toBe('OK') // SET overwrites any type
    expect(cli('TYPE l')).toBe('string')
  })
})

describe('키와 만료', () => {
  it('TTL: -2 없음, -1 만료 없음, 시간이 지나면 사라진다', () => {
    expect(cli('TTL k')).toBe('(integer) -2')
    cli('SET k v')
    expect(cli('TTL k')).toBe('(integer) -1')
    expect(cli('EXPIRE k 5')).toBe('(integer) 1')
    now += 2_000
    expect(cli('TTL k')).toBe('(integer) 3')
    expect(cli('PTTL k')).toBe('(integer) 3000')
    now += 3_000
    expect(cli('GET k')).toBe('(nil)')
    expect(cli('EXPIRE k 5')).toBe('(integer) 0')
  })

  it('PERSIST · EXPIRE NX/XX/GT/LT · 음수 만료는 바로 삭제', () => {
    cli('SET k v')
    expect(cli('EXPIRE k 10 XX')).toBe('(integer) 0')
    expect(cli('EXPIRE k 10 NX')).toBe('(integer) 1')
    expect(cli('EXPIRE k 5 GT')).toBe('(integer) 0')
    expect(cli('EXPIRE k 5 LT')).toBe('(integer) 1')
    expect(cli('PERSIST k')).toBe('(integer) 1')
    expect(cli('PERSIST k')).toBe('(integer) 0')
    expect(cli('EXPIRE k -1')).toBe('(integer) 1')
    expect(cli('EXISTS k')).toBe('(integer) 0')
  })

  it('DEL · EXISTS(겹쳐 세기) · RENAME · TYPE · DBSIZE · FLUSHDB', () => {
    cli('MSET a 1 b 2')
    expect(cli('EXISTS a a nope')).toBe('(integer) 2')
    expect(cli('DEL a nope')).toBe('(integer) 1')
    expect(cli('RENAME nope x')).toBe(`(error) ${E.noKey}`)
    expect(cli('RENAME b c')).toBe('OK')
    expect(cli('TYPE c')).toBe('string')
    expect(cli('TYPE b')).toBe('none')
    cli('SET d 1')
    expect(cli('RENAMENX c d')).toBe('(integer) 0')
    expect(cli('DBSIZE')).toBe('(integer) 2')
    expect(cli('FLUSHDB')).toBe('OK')
    expect(cli('DBSIZE')).toBe('(integer) 0')
  })

  it('KEYS 와 SCAN: 글롭 패턴, 커서는 끝나면 0', () => {
    for (const k of ['user:1', 'user:2', 'user:10', 'session:1', 'hello', 'hallo', 'hxllo']) cli(`SET ${k} x`)
    expect(cli('KEYS user:?').split('\n')).toEqual(['1) "user:1"', '2) "user:2"'])
    expect(r.run(['keys', 'h[ae]llo'])).toEqual({
      t: 'array',
      v: [
        { t: 'bulk', v: 'hello' },
        { t: 'bulk', v: 'hallo' },
      ],
    })
    expect(globToRegExp('h[^e]llo').test('hello')).toBe(false)
    expect(globToRegExp('h[a-b]llo').test('hallo')).toBe(true)
    expect(globToRegExp('a\\*b').test('a*b')).toBe(true)
    // Walk the whole keyspace three at a time.
    const seen: string[] = []
    let cursor = '0'
    let rounds = 0
    do {
      const reply = r.run(['scan', cursor, 'MATCH', 'user:*', 'COUNT', '3'])
      if (reply.t !== 'array') throw new Error('array')
      cursor = (reply.v[0] as { v: string }).v
      seen.push(...(reply.v[1] as { v: { v: string }[] }).v.map((x) => x.v))
      rounds += 1
    } while (cursor !== '0' && rounds < 10)
    expect(seen.sort()).toEqual(['user:1', 'user:10', 'user:2'])
    cli('LPUSH queue a')
    expect(cli('SCAN 0 TYPE list COUNT 100')).toBe('1) "0"\n2) 1) "queue"')
  })
})

describe('리스트 · 해시 · 셋', () => {
  it('리스트: 양쪽 넣고 빼기, 범위, 비면 키가 사라진다', () => {
    expect(cli('RPUSH l a b c')).toBe('(integer) 3')
    expect(cli('LPUSH l z')).toBe('(integer) 4')
    expect(cli('LRANGE l 0 -1')).toBe('1) "z"\n2) "a"\n3) "b"\n4) "c"')
    expect(cli('LRANGE l -2 100')).toBe('1) "b"\n2) "c"')
    expect(cli('LINDEX l -1')).toBe('"c"')
    expect(cli('LPOP l')).toBe('"z"')
    expect(cli('RPOP l 2')).toBe('1) "c"\n2) "b"')
    expect(cli('LSET l 5 x')).toBe('(error) ERR index out of range')
    expect(cli('LPOP l')).toBe('"a"')
    expect(cli('EXISTS l')).toBe('(integer) 0')
    expect(cli('LPUSHX l a')).toBe('(integer) 0')
  })

  it('LREM · LTRIM · LINSERT', () => {
    cli('RPUSH l hello hello foo hello')
    expect(cli('LREM l -2 hello')).toBe('(integer) 2')
    expect(cli('LRANGE l 0 -1')).toBe('1) "hello"\n2) "foo"')
    cli('RPUSH t one two three')
    expect(cli('LTRIM t 1 -1')).toBe('OK')
    expect(cli('LRANGE t 0 -1')).toBe('1) "two"\n2) "three"')
    expect(cli('LINSERT t BEFORE three 2.5')).toBe('(integer) 3')
    expect(cli('LINSERT t AFTER nope x')).toBe('(integer) -1')
  })

  it('해시', () => {
    expect(cli('HSET u name 하늘 age 24')).toBe('(integer) 2')
    expect(cli('HSET u age 25')).toBe('(integer) 0')
    expect(cli('HGET u age')).toBe('"25"')
    expect(cli('HGETALL u')).toBe('1) "name"\n2) "하늘"\n3) "age"\n4) "25"')
    expect(cli('HINCRBY u age 1')).toBe('(integer) 26')
    expect(cli('HINCRBY u name 1')).toBe('(error) ERR hash value is not an integer')
    expect(cli('HMGET u name nope')).toBe('1) "하늘"\n2) (nil)')
    expect(cli('HEXISTS u nope')).toBe('(integer) 0')
    expect(cli('HDEL u name age')).toBe('(integer) 2')
    expect(cli('EXISTS u')).toBe('(integer) 0')
    expect(cli('HSET u a')).toBe("(error) ERR wrong number of arguments for 'hset' command")
  })

  it('셋: 넣기 · 빼기 · 교집합 · 저장', () => {
    expect(cli('SADD a x y z')).toBe('(integer) 3')
    expect(cli('SADD a x')).toBe('(integer) 0')
    cli('SADD b y z w')
    expect(cli('SINTER a b')).toBe('1) "y"\n2) "z"')
    expect(cli('SDIFF a b')).toBe('1) "x"')
    expect(cli('SUNION a b')).toBe('1) "w"\n2) "x"\n3) "y"\n4) "z"')
    expect(cli('SINTERSTORE c a b')).toBe('(integer) 2')
    expect(cli('SCARD c')).toBe('(integer) 2')
    expect(cli('SISMEMBER a x')).toBe('(integer) 1')
    expect(cli('SMISMEMBER a x q')).toBe('1) (integer) 1\n2) (integer) 0')
    expect(cli('SREM a x y z')).toBe('(integer) 3')
    expect(cli('TYPE a')).toBe('none')
  })
})

describe('정렬셋 (랭킹)', () => {
  beforeEach(() => {
    cli('ZADD rank 100 kim 250 lee 180 park')
  })

  it('순위 · 점수 · 범위', () => {
    expect(cli('ZREVRANGE rank 0 1 WITHSCORES')).toBe('1) "lee"\n2) "250"\n3) "park"\n4) "180"')
    expect(cli('ZRANGE rank 0 -1')).toBe('1) "kim"\n2) "park"\n3) "lee"')
    expect(cli('ZREVRANK rank kim')).toBe('(integer) 2')
    expect(cli('ZRANK rank nope')).toBe('(nil)')
    expect(cli('ZSCORE rank park')).toBe('"180"')
    expect(cli('ZINCRBY rank 0.5 kim')).toBe('"100.5"')
    expect(cli('ZCOUNT rank 150 +inf')).toBe('(integer) 2')
    expect(cli('ZCOUNT rank (180 250')).toBe('(integer) 1')
    expect(cli('ZRANGEBYSCORE rank -inf 200 WITHSCORES LIMIT 0 1')).toBe('1) "kim"\n2) "100.5"')
    expect(cli('ZRANGE rank 300 0 BYSCORE REV')).toBe('1) "lee"\n2) "park"\n3) "kim"')
    expect(cli('ZRANGE rank 0 -1 LIMIT 0 1')).toBe(
      '(error) ERR syntax error, LIMIT is only supported in combination with either BYSCORE or BYLEX',
    )
  })

  it('ZADD 옵션: NX · XX · GT · LT · CH · INCR', () => {
    expect(cli('ZADD rank NX 1 kim 5 choi')).toBe('(integer) 1')
    expect(cli('ZSCORE rank kim')).toBe('"100"')
    expect(cli('ZADD rank XX CH 300 kim 1 nobody')).toBe('(integer) 1')
    expect(cli('ZADD rank GT 200 kim')).toBe('(integer) 0')
    expect(cli('ZSCORE rank kim')).toBe('"300"')
    expect(cli('ZADD rank LT CH 200 kim')).toBe('(integer) 1')
    expect(cli('ZADD rank INCR 5 kim')).toBe('"205"')
    expect(cli('ZADD rank NX XX 1 a')).toBe('(error) ERR XX and NX options at the same time are not compatible')
    expect(cli('ZADD rank abc kim')).toBe(`(error) ${E.notFloat}`)
  })

  it('같은 점수는 이름순, 지우기', () => {
    cli('ZADD tie 1 b 1 a 1 c')
    expect(cli('ZRANGE tie 0 -1')).toBe('1) "a"\n2) "b"\n3) "c"')
    expect(cli('ZREM rank kim nope')).toBe('(integer) 1')
    expect(cli('ZREMRANGEBYSCORE rank 0 200')).toBe('(integer) 1')
    expect(cli('ZREMRANGEBYRANK rank 0 0')).toBe('(integer) 1')
    expect(cli('EXISTS rank')).toBe('(integer) 0')
  })

  it('ZUNIONSTORE · ZINTERSTORE: 합치기, WEIGHTS, AGGREGATE, 셋은 점수 1', () => {
    cli('ZADD rank2 50 kim 70 choi')
    expect(cli('ZUNIONSTORE week 2 rank rank2')).toBe('(integer) 4')
    expect(cli('ZREVRANGE week 0 -1 WITHSCORES')).toBe(
      '1) "lee"\n2) "250"\n3) "park"\n4) "180"\n5) "kim"\n6) "150"\n7) "choi"\n8) "70"',
    )
    expect(cli('ZINTERSTORE both 2 rank rank2 AGGREGATE MAX')).toBe('(integer) 1')
    expect(cli('ZSCORE both kim')).toBe('"100"')
    expect(cli('ZUNIONSTORE w2 2 rank rank2 WEIGHTS 1 2')).toBe('(integer) 4')
    expect(cli('ZSCORE w2 kim')).toBe('"200"')
    cli('SADD vip kim')
    expect(cli('ZINTERSTORE v 2 rank vip')).toBe('(integer) 1')
    expect(cli('ZSCORE v kim')).toBe('"101"')
    expect(cli('ZUNIONSTORE x 3 rank rank2')).toBe('(error) ERR syntax error')
    expect(cli('ZINTERSTORE none 2 rank nokey')).toBe('(integer) 0')
    expect(cli('EXISTS none')).toBe('(integer) 0')
  })
})

describe('스트림', () => {
  it('XADD 자동 ID 는 시각 기반, 같은 ms 면 순번', () => {
    expect(cli('XADD orders * id 1')).toBe(`"${now}-0"`)
    expect(cli('XADD orders * id 2')).toBe(`"${now}-1"`)
    now += 5
    expect(cli('XADD orders * id 3')).toBe(`"${now}-0"`)
    expect(cli('XLEN orders')).toBe('(integer) 3')
    expect(cli('XADD orders 1-1 id 0')).toBe(
      '(error) ERR The ID specified in XADD is equal or smaller than the target stream top item',
    )
    expect(cli('XADD x 0-0 a 1')).toBe('(error) ERR The ID specified in XADD must be greater than 0-0')
  })

  it('XRANGE · XREVRANGE · XREAD · XTRIM · MAXLEN', () => {
    cli('XADD s 1-0 n 1')
    cli('XADD s 2-0 n 2')
    cli('XADD s 3-0 n 3')
    expect(cli('XRANGE s 2 + COUNT 1')).toBe('1) 1) "2-0"\n   2) 1) "n"\n      2) "2"')
    expect(cli('XREVRANGE s + - COUNT 1').split('\n')[0]).toBe('1) 1) "3-0"')
    expect(cli('XREAD COUNT 5 STREAMS s 2-0')).toBe(
      ['1) 1) "s"', '   2) 1) 1) "3-0"', '         2) 1) "n"', '            2) "3"'].join('\n'),
    )
    expect(cli('XREAD STREAMS s $')).toBe('(nil)')
    expect(cli('XREAD STREAMS s t 0')).toBe(
      "(error) ERR Unbalanced 'xread' list of streams: for each stream key an ID or '$' must be specified.",
    )
    expect(cli('XTRIM s MAXLEN 1')).toBe('(integer) 2')
    cli('XADD s MAXLEN ~ 2 4-0 n 4')
    cli('XADD s MAXLEN 2 5-0 n 5')
    expect(cli('XRANGE s - +').match(/"\d-0"/g)).toEqual(['"4-0"', '"5-0"'])
    expect(cli('XDEL s 4-0 9-0')).toBe('(integer) 1')
  })
})

describe('트랜잭션', () => {
  it('MULTI 로 쌓고 EXEC 에서 한꺼번에', () => {
    expect(cli('MULTI')).toBe('OK')
    expect(cli('INCR c')).toBe('QUEUED')
    expect(cli('INCR c')).toBe('QUEUED')
    expect(cli('EXEC')).toBe('1) (integer) 1\n2) (integer) 2')
    expect(cli('EXEC')).toBe('(error) ERR EXEC without MULTI')
    expect(cli('DISCARD')).toBe('(error) ERR DISCARD without MULTI')
  })

  it('실행 중 오류는 그 명령만 실패, 쌓을 때 오류는 전부 취소', () => {
    cli('SET word a')
    cli('MULTI')
    cli('INCR word')
    cli('SET ok 1')
    expect(cli('EXEC')).toBe(`1) (error) ${E.notInt}\n2) OK`)
    cli('MULTI')
    cli('SET x 1')
    expect(cli('NOPE')).toBe("(error) ERR unknown command 'NOPE', with args beginning with: ")
    expect(cli('EXEC')).toBe('(error) EXECABORT Transaction discarded because of previous errors.')
    expect(cli('EXISTS x')).toBe('(integer) 0')
    cli('MULTI')
    expect(cli('MULTI')).toBe('(error) ERR MULTI calls can not be nested')
    expect(cli('WATCH a')).toBe('(error) ERR WATCH inside MULTI is not allowed')
    expect(cli('DISCARD')).toBe('OK')
  })

  it('WATCH: 다른 클라이언트가 건드리면 EXEC 는 (nil)', () => {
    const other = newSession()
    cli('SET stock 1')
    cli('WATCH stock')
    cli('DECR stock', other) // someone else got there first
    cli('MULTI')
    cli('DECR stock')
    expect(cli('EXEC')).toBe('(nil)')
    expect(cli('GET stock')).toBe('"0"')
    // Untouched: it goes through.
    cli('WATCH stock')
    cli('MULTI')
    cli('DECR stock')
    expect(cli('EXEC')).toBe('1) (integer) -1')
  })

  it('WATCH 한 키가 만료돼도 EXEC 는 취소', () => {
    cli('SET lock me EX 1')
    cli('WATCH lock')
    now += 1_500
    cli('MULTI')
    cli('SET lock you')
    expect(cli('EXEC')).toBe('(nil)')
  })
})

describe('메모리', () => {
  it('MEMORY USAGE · INFO memory · CONFIG', () => {
    cli('SET k hello')
    expect(r.run(['memory', 'usage', 'k'])).toEqual({ t: 'int', v: expect.any(Number) as number })
    expect(cli('MEMORY USAGE nope')).toBe('(nil)')
    expect(cli('INFO memory')).toMatch(/^# Memory\nused_memory:\d+\n/)
    expect(cli('CONFIG GET maxmemory*')).toBe('1) "maxmemory"\n2) "0"\n3) "maxmemory-policy"\n4) "noeviction"')
    expect(cli('CONFIG SET maxmemory 1mb')).toBe('OK')
    expect(cli('CONFIG GET maxmemory')).toBe(`1) "maxmemory"\n2) "${1024 * 1024}"`)
    expect(cli('CONFIG SET maxmemory-policy fastest')).toMatch(/^\(error\) ERR CONFIG SET failed/)
  })

  it('noeviction: 가득 차면 쓰기는 OOM, 읽기와 지우기는 된다', () => {
    for (let i = 0; i < 20; i++) cli(`SET key:${i} ${'x'.repeat(100)}`)
    r.maxmemory = r.usedMemory() - 1
    expect(cli('SET more x')).toBe(`(error) ${E.oom}`)
    expect(cli('GET key:0')).toMatch(/^"x+"$/)
    expect(cli('DEL key:0 key:1')).toBe('(integer) 2')
    expect(cli('SET more x')).toBe('OK')
  })

  it('allkeys-lru 는 오래 안 쓴 키부터, volatile-ttl 은 만료가 가까운 키부터 버린다', () => {
    for (let i = 0; i < 5; i++) cli(`SET k${i} ${'x'.repeat(100)}`)
    cli('GET k0') // k0 is fresh now; k1 is the oldest
    r.maxmemory = r.usedMemory()
    cli('CONFIG SET maxmemory-policy allkeys-lru')
    cli(`SET k5 ${'x'.repeat(100)}`)
    cli(`SET k6 ${'x'.repeat(100)}`)
    expect(cli('EXISTS k1')).toBe('(integer) 0')
    expect(cli('EXISTS k0')).toBe('(integer) 1')
    expect(cli('INFO stats')).toMatch(/evicted_keys:[1-9]/)

    const v = new Redis(() => now)
    v.run(['set', 'a', 'x'.repeat(100), 'EX', '100'])
    v.run(['set', 'b', 'x'.repeat(100), 'EX', '10'])
    v.run(['set', 'c', 'x'.repeat(100)])
    v.maxmemory = v.usedMemory() - 1
    v.policy = 'volatile-ttl'
    v.run(['set', 'd', 'x'.repeat(100)])
    expect(v.keys().sort()).toEqual(['a', 'c', 'd'])
    // Only keys without a TTL left: nothing to evict.
    v.policy = 'volatile-lru'
    v.run(['persist', 'a'])
    v.maxmemory = v.usedMemory() - 1
    expect(v.run(['set', 'e', 'x'.repeat(100)])).toEqual({ t: 'error', v: E.oom })
  })
})

describe('저장과 범위', () => {
  it('dump 로 저장하고 불러와도 같다 (만료 · 설정 포함)', () => {
    cli('SET s v EX 100')
    cli('RPUSH l a b')
    cli('HSET h f v')
    cli('SADD set m')
    cli('ZADD z 1.5 m')
    cli('XADD x 1-1 a b')
    cli('CONFIG SET maxmemory-policy allkeys-lru')
    const copy = new Redis(() => now)
    copy.load(JSON.parse(JSON.stringify(r.dump())))
    const c = (line: string) => formatReply(copy.run(splitArgs(line)!)).join('\n')
    expect(c('TTL s')).toBe('(integer) 100')
    expect(c('LRANGE l 0 -1')).toBe('1) "a"\n2) "b"')
    expect(c('HGET h f')).toBe('"v"')
    expect(c('ZSCORE z m')).toBe('"1.5"')
    expect(c('XLEN x')).toBe('(integer) 1')
    expect(c('XADD x 1-1 a b')).toMatch(/equal or smaller/)
    expect(copy.policy).toBe('allkeys-lru')
  })

  it('명령은 60개가 넘고, 범위 밖 명령은 모른다고 말한다', () => {
    expect(SUPPORTED.length).toBeGreaterThan(60)
    expect(cli('SUBSCRIBE news')).toMatch(/unknown command 'SUBSCRIBE'/)
  })
})

describe('터미널 redis-cli 와 콘솔은 같은 서버', () => {
  let t = testWorkspace(freshDisk())
  async function sh(line: string): Promise<string> {
    const from = t.output.length
    await t.shell.run(line)
    return plainText(t.output.slice(from).join('')).trimEnd()
  }
  beforeEach(() => {
    t = testWorkspace(freshDisk())
  })

  it('redis-cli 한 줄 → 디스크에 저장 → 콘솔에서 보인다', async () => {
    expect(await sh('redis-cli SET greeting "hello world"')).toBe('OK')
    expect(await sh('redis-cli GET greeting')).toBe('"hello world"')
    expect(await sh('redis-cli INCR visits')).toBe('(integer) 1')
    expect(await t.ws.disk.exists(REDIS_DUMP)).toBe(true)
    const console = newSession()
    expect(await runLine(t.ws.disk, 'GET greeting', console)).toEqual(['"hello world"'])
    expect(await runLine(t.ws.disk, 'GET "unclosed', console)).toEqual(['Invalid argument(s)'])
  })

  it('파이프로 넘기면 --raw 처럼 따옴표 없이, --scan 은 키 목록', async () => {
    await sh('redis-cli MSET user:1 kim user:2 lee order:1 x')
    expect(await sh('redis-cli GET user:1 | cat')).toBe('kim')
    expect(await sh('redis-cli --raw INCR n')).toBe('1')
    expect((await sh("redis-cli --scan --pattern 'user:*'")).split('\n').sort()).toEqual(['user:1', 'user:2'])
    expect(await sh('redis-cli KEYS "*" | wc -l')).toBe('4')
  })

  it('다른 서버 · 대화형 · 범위 밖 명령은 안내', async () => {
    expect(await sh('redis-cli -h cache.prod PING')).toBe(
      'Could not connect to Redis at cache.prod:6379: Connection refused',
    )
    expect(await sh('redis-cli')).toMatch(/대화형 모드는 지원하지 않아요/)
    expect(await sh('redis-cli SUBSCRIBE news')).toMatch(/Pub\/Sub 와 MONITOR 는/)
    expect(await sh('redis-cli -n 3 PING')).toBe('(error) ERR DB index is out of range')
  })

  it('저장된 만료는 다시 열어도 이어진다', async () => {
    let clock = 1_000_000
    await withRedis(
      t.ws.disk,
      (r) => r.run(['set', 'session', 'abc', 'EX', '60']),
      () => clock,
    )
    clock += 30_000
    expect(
      await withRedis(
        t.ws.disk,
        (r) => r.ttlOf('session'),
        () => clock,
      ),
    ).toBe(30)
    clock += 31_000
    expect(
      await withRedis(
        t.ws.disk,
        (r) => r.keys(),
        () => clock,
      ),
    ).toEqual([])
  })

  it('Redis 쓰기 명령만 헛손질로 센다', () => {
    expect(isAttempt('SET k v', 'redis')).toBe(true)
    expect(isAttempt('GET k', 'redis')).toBe(false)
    expect(isAttempt('TTL k', 'redis')).toBe(false)
    expect(isAttempt('redis-cli DEL k', 'shell')).toBe(true)
    expect(isAttempt('redis-cli -n 0 GET k', 'shell')).toBe(false)
    expect(isAttempt('redis-cli --scan --pattern "a:*"', 'shell')).toBe(false)
    expect(isAttempt('redis-cli LRANGE l 0 -1 | xargs redis-cli SADD s', 'shell')).toBe(true)
    expect(isAttempt('redis-cli LRANGE l 0 -1 | sort | uniq -d', 'shell')).toBe(false)
    expect(redisReadOnly('GET')).toBe(true)
    expect(redisReadOnly('config')).toBe(false)
  })

  it('Redis 콘솔은 주니어부터 PC 에 깔린다', () => {
    expect(appsFor('intern').map((a) => a.id)).not.toContain('redis')
    expect(appsFor('junior').map((a) => a.id)).toContain('redis')
  })
})

describe('INFO 통계', () => {
  it('읽기만 해도 처리한 명령 수는 저장된다', async () => {
    const disk = freshDisk()
    await runLine(disk, 'SET a 1', newSession())
    await runLine(disk, 'GET a', newSession())
    await runLine(disk, 'GET a', newSession())
    expect((await runLine(disk, 'INFO stats', newSession())).join('\n')).toMatch(/total_commands_processed:4/)
  })
})
