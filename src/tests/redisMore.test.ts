import { beforeEach, describe, expect, it } from 'vitest'
import { formatReply, splitArgs } from '../redis/cli'
import { Redis, newSession, redisReadOnly } from '../redis/engine'

/**
 * The commands added after the first Redis console: consumer groups, collection scans, pops and
 * moves. Each expectation is what Redis 7 answers (redis.io), printed the way redis-cli prints it.
 */

let now = 1_700_000_000_000
let r: Redis
beforeEach(() => {
  now = 1_700_000_000_000
  r = new Redis(() => now)
})
const cli = (line: string) => formatReply(r.run(splitArgs(line)!, newSession())).join('\n')
const all = (...lines: string[]) => lines.map(cli)

describe('스트림 컨슈머 그룹', () => {
  beforeEach(() => {
    all('XADD orders 1-0 item a', 'XADD orders 2-0 item b', 'XADD orders 3-0 item c')
  })

  it('그룹을 만들고, 새 메시지는 > 로 나눠 받는다', () => {
    expect(cli('XGROUP CREATE orders shipping 0')).toBe('OK')
    expect(cli('XGROUP CREATE orders shipping 0')).toBe('(error) BUSYGROUP Consumer Group name already exists')
    expect(cli('XREADGROUP GROUP shipping alice COUNT 2 STREAMS orders >')).toBe(
      [
        '1) 1) "orders"',
        '   2) 1) 1) "1-0"',
        '         2) 1) "item"',
        '            2) "a"',
        '      2) 1) "2-0"',
        '         2) 1) "item"',
        '            2) "b"',
      ].join('\n'),
    )
    // bob gets what alice did not: each entry goes to one consumer.
    expect(cli('XREADGROUP GROUP shipping bob STREAMS orders >')).toContain('"3-0"')
    expect(cli('XREADGROUP GROUP shipping bob STREAMS orders >')).toBe('(nil)')
  })

  it('XPENDING 요약과 상세, XACK 로 처리 완료', () => {
    cli('XGROUP CREATE orders shipping 0')
    cli('XREADGROUP GROUP shipping alice COUNT 2 STREAMS orders >')
    cli('XREADGROUP GROUP shipping bob STREAMS orders >')
    expect(cli('XPENDING orders shipping')).toBe(
      [
        '1) (integer) 3',
        '2) "1-0"',
        '3) "3-0"',
        '4) 1) 1) "alice"',
        '      2) "2"',
        '   2) 1) "bob"',
        '      2) "1"',
      ].join('\n'),
    )
    now += 5000
    expect(cli('XPENDING orders shipping - + 10 alice')).toBe(
      [
        '1) 1) "1-0"',
        '   2) "alice"',
        '   3) (integer) 5000',
        '   4) (integer) 1',
        '2) 1) "2-0"',
        '   2) "alice"',
        '   3) (integer) 5000',
        '   4) (integer) 1',
      ].join('\n'),
    )
    expect(cli('XACK orders shipping 1-0 2-0 9-0')).toBe('(integer) 2')
    expect(cli('XPENDING orders shipping')).toContain('(integer) 1')
    expect(cli('XACK orders nogroup 3-0')).toBe('(integer) 0')
  })

  it('처리 못 한 메시지는 0 으로 다시 읽고, 오래되면 XCLAIM 으로 넘겨받는다', () => {
    cli('XGROUP CREATE orders shipping 0')
    cli('XREADGROUP GROUP shipping alice COUNT 1 STREAMS orders >')
    // alice restarts: 0 gives back her own pending entries, and the delivery count goes up.
    expect(cli('XREADGROUP GROUP shipping alice STREAMS orders 0')).toContain('"1-0"')
    expect(cli('XPENDING orders shipping - + 10')).toContain('4) (integer) 2')
    now += 60_000
    expect(cli('XCLAIM orders shipping bob 30000 1-0 JUSTID')).toBe('1) "1-0"')
    expect(cli('XPENDING orders shipping - + 10')).toContain('"bob"')
    // Too soon for another claim.
    expect(cli('XCLAIM orders shipping alice 30000 1-0')).toBe('(empty array)')
  })

  it('XINFO 와 XGROUP 관리 명령', () => {
    cli('XGROUP CREATE orders shipping $')
    expect(cli('XREADGROUP GROUP shipping alice STREAMS orders >')).toBe('(nil)')
    cli('XADD orders 4-0 item d')
    cli('XREADGROUP GROUP shipping alice STREAMS orders >')
    expect(cli('XINFO GROUPS orders')).toBe(
      [
        '1) 1) "name"',
        '   2) "shipping"',
        '   3) "consumers"',
        '   4) (integer) 1',
        '   5) "pending"',
        '   6) (integer) 1',
        '   7) "last-delivered-id"',
        '   8) "4-0"',
      ].join('\n'),
    )
    expect(cli('XINFO STREAM orders')).toContain('"last-generated-id"')
    expect(cli('XINFO CONSUMERS orders shipping')).toContain('"alice"')
    expect(cli('XGROUP CREATECONSUMER orders shipping carol')).toBe('(integer) 1')
    expect(cli('XGROUP DELCONSUMER orders shipping alice')).toBe('(integer) 1')
    expect(cli('XGROUP SETID orders shipping 0')).toBe('OK')
    expect(cli('XGROUP DESTROY orders shipping')).toBe('(integer) 1')
    expect(cli('XREADGROUP GROUP shipping alice STREAMS orders >')).toBe(
      "(error) NOGROUP No such key 'orders' or consumer group 'shipping' in XREADGROUP with GROUP option",
    )
    expect(cli('XGROUP CREATE nostream g $')).toContain('MKSTREAM')
    expect(cli('XGROUP CREATE nostream g $ MKSTREAM')).toBe('OK')
    expect(cli('TYPE nostream')).toBe('stream')
  })

  it('그룹은 저장했다 불러도 그대로', () => {
    cli('XGROUP CREATE orders shipping 0')
    cli('XREADGROUP GROUP shipping alice STREAMS orders >')
    const again = new Redis(() => now)
    again.load(JSON.parse(JSON.stringify(r.dump())))
    expect(formatReply(again.run(['XPENDING', 'orders', 'shipping'], newSession()))[0]).toBe('1) (integer) 3')
  })
})

describe('컬렉션 훑기와 꺼내기 · 옮기기', () => {
  it('HSCAN · SSCAN · ZSCAN: 작은 컬렉션은 한 번에, MATCH 로 거르기', () => {
    all('HSET user:1 name kim city seoul cat nabi', 'SADD tags a b c', 'ZADD rank 3 c 1 a 2 b')
    expect(cli('HSCAN user:1 0 MATCH c*')).toBe(
      ['1) "0"', '2) 1) "city"', '   2) "seoul"', '   3) "cat"', '   4) "nabi"'].join('\n'),
    )
    expect(cli('HSCAN user:1 0 NOVALUES')).toBe(['1) "0"', '2) 1) "name"', '   2) "city"', '   3) "cat"'].join('\n'))
    expect(cli('SSCAN tags 0')).toBe(['1) "0"', '2) 1) "a"', '   2) "b"', '   3) "c"'].join('\n'))
    expect(cli('ZSCAN rank 0')).toContain('2) 1) "a"\n   2) "1"')
  })

  it('큰 컬렉션은 COUNT 만큼씩, 커서가 0 이 될 때까지', () => {
    cli(`SADD big ${Array.from({ length: 200 }, (_, i) => `m${String(i).padStart(3, '0')}`).join(' ')}`)
    const first = r.run(['SSCAN', 'big', '0', 'COUNT', '150'], newSession())
    expect(formatReply(first)[0]).toBe('1) "150"')
    const second = r.run(['SSCAN', 'big', '150', 'COUNT', '150'], newSession())
    expect(formatReply(second)[0]).toBe('1) "0"')
  })

  it('ZPOPMIN · ZPOPMAX', () => {
    cli('ZADD rank 1 a 2 b 3 c')
    expect(cli('ZPOPMIN rank')).toBe('1) "a"\n2) "1"')
    expect(cli('ZPOPMAX rank 5')).toBe('1) "c"\n2) "3"\n3) "b"\n4) "2"')
    expect(cli('EXISTS rank')).toBe('(integer) 0')
    expect(cli('ZPOPMIN rank')).toBe('(empty array)')
  })

  it('LMOVE · RPOPLPUSH: 작업 큐에서 처리 중 목록으로', () => {
    cli('RPUSH jobs j1 j2 j3')
    expect(cli('LMOVE jobs doing LEFT RIGHT')).toBe('"j1"')
    expect(cli('RPOPLPUSH jobs doing')).toBe('"j3"')
    expect(cli('LRANGE doing 0 -1')).toBe('1) "j3"\n2) "j1"')
    expect(cli('LMOVE jobs doing UP DOWN')).toBe('(error) ERR syntax error')
    cli('SET str x')
    expect(cli('LMOVE jobs str LEFT LEFT')).toContain('WRONGTYPE')
    expect(cli('LRANGE jobs 0 -1')).toBe('1) "j2"')
    expect(cli('LMOVE nothing doing LEFT LEFT')).toBe('(nil)')
  })

  it('LPOS: 위치 찾기, RANK · COUNT · MAXLEN', () => {
    cli('RPUSH l a b c 1 2 3 c c')
    expect(cli('LPOS l c')).toBe('(integer) 2')
    expect(cli('LPOS l c RANK 2')).toBe('(integer) 6')
    expect(cli('LPOS l c RANK -1')).toBe('(integer) 7')
    expect(cli('LPOS l c COUNT 0')).toBe('1) (integer) 2\n2) (integer) 6\n3) (integer) 7')
    expect(cli('LPOS l c COUNT 2 MAXLEN 3')).toBe('1) (integer) 2')
    expect(cli('LPOS l z')).toBe('(nil)')
    expect(cli('LPOS l c RANK 0')).toContain("RANK can't be zero")
  })

  it('GETEX: 읽으면서 만료 바꾸기', () => {
    cli('SET session abc')
    expect(cli('GETEX session EX 60')).toBe('"abc"')
    expect(cli('TTL session')).toBe('(integer) 60')
    expect(cli('GETEX session PERSIST')).toBe('"abc"')
    expect(cli('TTL session')).toBe('(integer) -1')
    expect(cli('GETEX nope EX 10')).toBe('(nil)')
    expect(cli('GETEX session EX 0')).toBe("(error) ERR invalid expire time in 'getex' command")
  })

  it('읽기 전용인 것과 아닌 것', () => {
    for (const c of ['hscan', 'sscan', 'zscan', 'lpos', 'xpending', 'xinfo']) expect(redisReadOnly(c)).toBe(true)
    for (const c of ['zpopmin', 'lmove', 'getex', 'xreadgroup', 'xack', 'xclaim', 'xgroup'])
      expect(redisReadOnly(c)).toBe(false)
  })
})
