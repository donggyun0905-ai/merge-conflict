import type { RefEntry } from './types'

/**
 * Redis: the commands a data team uses every day, run with redis-cli in the terminal (the Redis
 * console takes the same lines without `redis-cli`). Every example starts from an empty server.
 */
const cli = (cmd: string) => new RegExp(`redis-cli\\b[^|]*\\b(${cmd})\\b`)

export const redisEntries: RefEntry[] = [
  {
    id: 'redis-set',
    name: 'SET · GET',
    summary: '문자열 값 넣고 읽기 (만료 · 없을 때만)',
    syntax: ['SET 키 값 [EX 초 | PX 밀리초] [NX | XX] [GET]', 'GET 키'],
    body: 'Redis 의 가장 기본 자료형은 문자열이에요. `SET` 으로 넣고 `GET` 으로 읽어요. 캐시는 거의 항상 `EX` 로 만료를 같이 걸고, 락은 `NX`(없을 때만)와 `PX` 를 같이 써요.',
    options: [
      ['EX 초 · PX 밀리초', '만료 시간 (지나면 키가 저절로 사라짐)'],
      ['NX', '키가 없을 때만 (락 · 중복 방지). 이미 있으면 (nil)'],
      ['XX', '키가 있을 때만'],
      ['GET', '바꾸기 전 값을 돌려줌'],
    ],
    examples: [
      {
        title: '넣고 읽기',
        steps: [
          { cmd: 'redis-cli SET station:name:2204 강남역', out: 'OK' },
          { cmd: 'redis-cli GET station:name:2204', out: '"강남역"' },
          { cmd: 'redis-cli GET station:name:9999', out: '(nil)' },
        ],
      },
      {
        title: '락: 없을 때만 잡기',
        steps: [
          { cmd: 'redis-cli SET lock:coupon server-a NX PX 3000', out: 'OK' },
          { cmd: 'redis-cli SET lock:coupon server-b NX PX 3000', out: '(nil)' },
          { cmd: 'redis-cli GET lock:coupon', out: '"server-a"' },
        ],
      },
    ],
    cautions: [
      '값에 공백이 있으면 따옴표로 감싸요: `SET greeting "hello redis"`.',
      '캐시 키에 `EX` 를 빼먹으면 원본이 바뀌어도 옛 값이 영원히 남아요.',
    ],
    chapters: ['redis-cache', 'redis-lock'],
    seeAlso: ['redis-expire', 'redis-del', 'redis-incr'],
    pattern: cli('SET|GET'),
  },
  {
    id: 'redis-del',
    name: 'DEL · EXISTS · TYPE',
    summary: '키 지우기 · 있는지 · 무슨 자료형인지',
    syntax: ['DEL 키 [키 …]', 'EXISTS 키 [키 …]', 'TYPE 키'],
    body: '`DEL` 은 지운 키 개수를, `EXISTS` 는 있는 키 개수를 돌려줘요. 캐시 무효화는 보통 `DEL` 한 번이에요. 다음 조회가 원본에서 새 값을 가져와 다시 채워요.',
    options: [
      ['DEL', '지운 개수 (없는 키는 0)'],
      ['EXISTS', '있는 개수 (같은 키를 두 번 적으면 두 번 셈)'],
      ['TYPE', 'string · list · hash · set · zset · stream · none'],
    ],
    examples: [
      {
        title: '캐시 무효화',
        setup: ['redis-cli SET station:name:2204 강남', 'redis-cli SET station:name:2205 역삼'],
        steps: [
          { cmd: 'redis-cli EXISTS station:name:2204 station:name:2205 station:name:9', out: '(integer) 2' },
          { cmd: 'redis-cli DEL station:name:2204', out: '(integer) 1' },
          { cmd: 'redis-cli TYPE station:name:2205', out: 'string' },
        ],
      },
    ],
    cautions: [
      '`FLUSHALL` · `FLUSHDB` 는 같은 서버의 세션 · 락까지 전부 지워요. 지울 키만 골라서 `DEL`.',
      '키가 아주 많은 자료형(긴 리스트 · 큰 해시)을 `DEL` 하면 잠깐 서버가 멈출 수 있어요. 실무에선 `UNLINK` 도 써요.',
    ],
    danger:
      '패턴으로 지울 땐 `--scan --pattern` 결과를 먼저 눈으로 보고 `xargs redis-cli DEL` 로 넘겨요. 세션(session:*) 같은 키가 섞이지 않았는지 확인!',
    chapters: ['redis-cache'],
    seeAlso: ['redis-scan', 'redis-set'],
    pattern: cli('DEL|EXISTS|TYPE'),
  },
  {
    id: 'redis-expire',
    name: 'EXPIRE · TTL · PERSIST',
    summary: '만료 걸기 · 남은 시간 보기 · 만료 풀기',
    syntax: ['EXPIRE 키 초 [NX | XX | GT | LT]', 'TTL 키', 'PERSIST 키'],
    body: '`TTL` 은 남은 초를 돌려줘요. **-1** 이면 만료가 없는 키(지우기 전까지 영원히), **-2** 면 키가 없어요. 캐시 장애에서 제일 먼저 보는 숫자예요.',
    options: [
      ['EXPIRE', '만료 걸기 (1: 걸림, 0: 키 없음)'],
      ['PEXPIRE · PTTL', '밀리초 단위'],
      ['PERSIST', '만료를 없앰'],
      ['NX · GT', '만료가 없을 때만 · 더 길 때만'],
    ],
    examples: [
      {
        title: '만료 없는 키 찾고 걸기',
        setup: ['redis-cli SET bus:arrival:101 3분'],
        steps: [
          { cmd: 'redis-cli TTL bus:arrival:101', out: '(integer) -1' },
          { cmd: 'redis-cli EXPIRE bus:arrival:101 30', out: '(integer) 1' },
          { cmd: 'redis-cli TTL bus:arrival:999', out: '(integer) -2' },
          { cmd: 'redis-cli PERSIST bus:arrival:101', out: '(integer) 1' },
          { cmd: 'redis-cli TTL bus:arrival:101', out: '(integer) -1' },
        ],
      },
    ],
    cautions: [
      '`SET` 으로 값을 다시 쓰면 걸려 있던 만료가 사라져요(KEEPTTL 을 주지 않으면). 다시 쓸 때도 `EX` 를 같이.',
    ],
    chapters: ['redis-cache'],
    seeAlso: ['redis-set', 'redis-memory'],
    pattern: cli('EXPIRE|TTL|PERSIST'),
  },
  {
    id: 'redis-incr',
    name: 'INCR · INCRBY',
    summary: '숫자를 한 번에 올리기 (카운터 · 요청 수)',
    syntax: ['INCR 키', 'INCRBY 키 n', 'DECR 키'],
    body: '읽고 더하고 쓰는 일을 Redis 안에서 한 번에 해요. 여러 서버가 동시에 올려도 하나도 안 빠져요. 요청 제한(rate limit) · 조회수 · 순번에 써요. 키가 없으면 0 에서 시작해요.',
    options: [
      ['INCR · DECR', '1 올리기 · 내리기'],
      ['INCRBY · DECRBY', 'n 만큼'],
      ['INCRBYFLOAT', '소수'],
    ],
    examples: [
      {
        title: '분당 요청 수 세기',
        steps: [
          { cmd: 'redis-cli INCR rate:kb-insure:0915', out: '(integer) 1' },
          { cmd: 'redis-cli INCR rate:kb-insure:0915', out: '(integer) 2' },
          { cmd: 'redis-cli INCRBY rate:kb-insure:0915 10', out: '(integer) 12' },
          { cmd: 'redis-cli SET name kim', out: 'OK' },
          { cmd: 'redis-cli INCR name', out: '(error) ERR value is not an integer or out of range' },
        ],
      },
    ],
    cautions: ['앱에서 `GET` → +1 → `SET` 으로 하면 동시에 들어온 요청끼리 덮어써서 숫자가 빠져요. `INCR` 를 써요.'],
    chapters: ['redis-lock'],
    seeAlso: ['redis-set', 'redis-expire'],
    pattern: cli('INCR|INCRBY|DECR'),
  },
  {
    id: 'redis-hash',
    name: 'HSET · HGETALL',
    summary: '필드가 여러 개인 값 (객체 하나)',
    syntax: ['HSET 키 필드 값 [필드 값 …]', 'HGET 키 필드', 'HGETALL 키', 'HINCRBY 키 필드 n'],
    body: '한 키 안에 필드 · 값 쌍을 여러 개 둬요. 회원 프로필처럼 일부 필드만 자주 바꾸는 값에 좋아요. 통째로 JSON 문자열로 넣으면 필드 하나 바꾸려고 전부 읽고 다시 써야 해요.',
    options: [
      ['HSET', '새로 생긴 필드 수'],
      ['HGET · HMGET', '필드 하나 · 여러 개'],
      ['HDEL · HEXISTS · HLEN', '필드 지우기 · 있는지 · 개수'],
      ['HINCRBY', '필드 숫자 올리기'],
    ],
    examples: [
      {
        title: '회원 프로필',
        steps: [
          { cmd: 'redis-cli HSET member:1042 name 김하늘 grade gold points 1200', out: '(integer) 3' },
          { cmd: 'redis-cli HGET member:1042 grade', out: '"gold"' },
          { cmd: 'redis-cli HINCRBY member:1042 points 300', out: '(integer) 1500' },
          {
            cmd: 'redis-cli HGETALL member:1042',
            out: '1) "name"\n2) "김하늘"\n3) "grade"\n4) "gold"\n5) "points"\n6) "1500"',
          },
        ],
      },
    ],
    cautions: ['해시 필드에는 만료를 따로 걸 수 없어요. 만료는 키 전체에.'],
    chapters: ['redis-cache'],
    seeAlso: ['redis-set', 'redis-incr'],
    pattern: cli('HSET|HGET|HGETALL|HINCRBY'),
  },
  {
    id: 'redis-list',
    name: 'LPUSH · RPUSH · LRANGE',
    summary: '순서 있는 목록 (큐 · 최근 기록)',
    syntax: ['LPUSH · RPUSH 키 값 [값 …]', 'LRANGE 키 시작 끝', 'LPOP · RPOP 키', 'LLEN 키'],
    body: '양 끝에서 넣고 뺄 수 있는 목록이에요. 최근 본 상품 · 작업 큐 · 발급 기록에 써요. `LRANGE 키 0 -1` 은 전부. 같은 값이 여러 번 들어갈 수 있어요(중복을 막으려면 Set).',
    options: [
      ['LPUSH · RPUSH', '왼쪽(앞) · 오른쪽(뒤)에 넣기'],
      ['LPOP · RPOP', '앞 · 뒤에서 빼기'],
      ['LRANGE 0 -1', '전부 (-1 은 마지막)'],
      ['LTRIM 0 9', '앞 10개만 남기기'],
    ],
    examples: [
      {
        title: '발급 기록과 중복 찾기',
        steps: [
          { cmd: 'redis-cli RPUSH coupon:issued u1 u2 u3 u2', out: '(integer) 4' },
          { cmd: 'redis-cli LLEN coupon:issued', out: '(integer) 4' },
          { cmd: 'redis-cli LRANGE coupon:issued 0 -1 | sort | uniq -d', out: 'u2' },
          { cmd: 'redis-cli LPOP coupon:issued', out: '"u1"' },
        ],
      },
    ],
    cautions: ['리스트가 길면 `LRANGE 0 -1` 이 무거워요. 보여 줄 만큼만 읽거나 `LTRIM` 으로 길이를 묶어 둬요.'],
    chapters: ['redis-lock'],
    seeAlso: ['redis-sadd', 'redis-scan'],
    pattern: cli('LPUSH|RPUSH|LRANGE|LPOP|RPOP|LLEN'),
  },
  {
    id: 'redis-sadd',
    name: 'SADD · SMEMBERS · SCARD',
    summary: '중복 없는 모음 (받은 사람 · 태그)',
    syntax: ['SADD 키 값 [값 …]', 'SISMEMBER 키 값', 'SMEMBERS 키', 'SCARD 키', 'SINTER · SUNION 키 …'],
    body: '같은 값은 한 번만 들어가요. `SADD` 는 새로 들어간 개수를 돌려줘서, 1 이면 처음 · 0 이면 이미 있음. "한 사람에게 한 번만" 을 한 줄로 지킬 수 있어요.',
    options: [
      ['SADD', '새로 들어간 개수 (이미 있으면 0)'],
      ['SISMEMBER', '있으면 1'],
      ['SCARD', '개수'],
      ['SINTER · SUNION · SDIFF', '교집합 · 합집합 · 차집합'],
    ],
    examples: [
      {
        title: '쿠폰은 한 사람에게 한 번',
        steps: [
          { cmd: 'redis-cli SADD coupon:users u1 u2', out: '(integer) 2' },
          { cmd: 'redis-cli SADD coupon:users u2', out: '(integer) 0' },
          { cmd: 'redis-cli SISMEMBER coupon:users u1', out: '(integer) 1' },
          { cmd: 'redis-cli SCARD coupon:users', out: '(integer) 2' },
        ],
      },
    ],
    cautions: ['`SMEMBERS` 의 순서는 정해져 있지 않아요. 순서가 필요하면 정렬셋.'],
    chapters: ['redis-lock'],
    seeAlso: ['redis-list', 'redis-zadd'],
    pattern: cli('SADD|SMEMBERS|SCARD|SISMEMBER'),
  },
  {
    id: 'redis-zadd',
    name: 'ZADD · ZREVRANGE · ZUNIONSTORE',
    summary: '점수로 정렬된 모음 (랭킹)',
    syntax: [
      'ZADD 키 점수 값 [점수 값 …]',
      'ZREVRANGE 키 시작 끝 [WITHSCORES]',
      'ZINCRBY 키 n 값',
      'ZUNIONSTORE 새키 개수 키 … [WEIGHTS …] [AGGREGATE SUM|MIN|MAX]',
    ],
    body: '값마다 점수가 붙고 늘 점수순으로 정렬돼 있어요. 랭킹은 `ZREVRANGE 0 2`(높은 순 3명) 한 줄. 날짜별 랭킹을 `ZUNIONSTORE` 로 합치면 주간 랭킹이 Redis 안에서 만들어져요.',
    options: [
      ['ZREVRANGE · ZRANGE', '높은 순 · 낮은 순 (WITHSCORES 로 점수도)'],
      ['ZREVRANK · ZSCORE', '순위 (0 부터) · 점수'],
      ['ZINCRBY', '점수 더하기'],
      ['ZUNIONSTORE · ZINTERSTORE', '여러 랭킹 합치기 (같은 값은 점수를 더함)'],
    ],
    examples: [
      {
        title: '오늘 랭킹',
        steps: [
          { cmd: 'redis-cli ZADD walk:day:1 9000 kim 12000 lee 7500 park', out: '(integer) 3' },
          { cmd: 'redis-cli ZINCRBY walk:day:1 4000 park', out: '"11500"' },
          { cmd: 'redis-cli ZREVRANGE walk:day:1 0 1 WITHSCORES', out: '1) "lee"\n2) "12000"\n3) "park"\n4) "11500"' },
          { cmd: 'redis-cli ZREVRANK walk:day:1 kim', out: '(integer) 2' },
        ],
      },
      {
        title: '이틀 랭킹 합치기',
        setup: ['redis-cli ZADD walk:day:1 9000 kim 12000 lee', 'redis-cli ZADD walk:day:2 8000 kim 3000 choi'],
        steps: [
          { cmd: 'redis-cli ZUNIONSTORE walk:week 2 walk:day:1 walk:day:2', out: '(integer) 3' },
          {
            cmd: 'redis-cli ZREVRANGE walk:week 0 -1 WITHSCORES',
            out: '1) "kim"\n2) "17000"\n3) "lee"\n4) "12000"\n5) "choi"\n6) "3000"',
          },
        ],
      },
    ],
    cautions: ['점수가 같으면 값의 사전순이에요.', '합친 랭킹 키에도 `EXPIRE` 를 걸어 두면 지난주 키가 쌓이지 않아요.'],
    chapters: ['redis-zset'],
    seeAlso: ['redis-sadd', 'redis-expire'],
    pattern: cli('ZADD|ZREVRANGE|ZRANGE|ZINCRBY|ZUNIONSTORE|ZINTERSTORE'),
  },
  {
    id: 'redis-scan',
    name: '--scan · SCAN',
    summary: '키를 조금씩 찾기 (KEYS 대신)',
    syntax: ['redis-cli --scan --pattern "패턴"', 'SCAN 커서 [MATCH 패턴] [COUNT n]'],
    body: '`KEYS *` 는 키가 많으면 그동안 서버 전체를 멈춰요. `SCAN` 은 조금씩 나눠 훑고, 커서가 0 으로 돌아오면 끝이에요. 터미널에선 `redis-cli --scan` 이 커서를 알아서 돌려 줘요.',
    options: [
      ['--pattern', '글롭 패턴: `*` 아무 글자, `?` 한 글자'],
      ['MATCH · COUNT', '패턴 · 한 번에 훑을 양(힌트)'],
      ['| xargs redis-cli 명령', '찾은 키마다 명령 (DEL · EXPIRE)'],
    ],
    examples: [
      {
        title: '패턴으로 찾고 한꺼번에 만료',
        setup: ['redis-cli SET bus:arrival:101 a', 'redis-cli SET bus:arrival:102 b', 'redis-cli SET session:u1 x'],
        steps: [
          { cmd: 'redis-cli --scan --pattern "bus:arrival:*" | sort', out: 'bus:arrival:101\nbus:arrival:102' },
          {
            cmd: 'redis-cli --scan --pattern "bus:arrival:*" | xargs -I{} redis-cli EXPIRE {} 30',
            out: '(integer) 1\n(integer) 1',
          },
          { cmd: 'redis-cli TTL session:u1', out: '(integer) -1' },
        ],
      },
    ],
    cautions: ['SCAN 은 같은 키를 두 번 돌려줄 수도 있어요. 지우기처럼 여러 번 해도 같은 명령에 써요.'],
    danger: '운영 Redis 에서 `KEYS *` 는 금지인 회사가 많아요. 키가 수백만 개면 몇 초씩 모든 요청이 멈춰요.',
    chapters: ['redis-cache', 'redis-memory'],
    seeAlso: ['redis-del', 'redis-expire'],
    pattern: /redis-cli\b[^|]*(--scan|\bSCAN\b)/,
  },
  {
    id: 'redis-memory',
    name: 'INFO memory · MEMORY USAGE · CONFIG',
    summary: '메모리 사용량 · 키 크기 · 꽉 찼을 때 정책',
    syntax: ['INFO memory', 'MEMORY USAGE 키', 'CONFIG GET maxmemory-policy', 'CONFIG SET maxmemory-policy 정책'],
    body: 'Redis 는 모든 데이터를 메모리에 둬요. `maxmemory` 에 닿으면 `maxmemory-policy` 대로: **noeviction** 은 쓰기를 거절(OOM), **allkeys-lru** 는 오래 안 쓴 키부터 버려요. 장애 땐 `INFO memory` → 큰 키 찾기 순서로 봐요.',
    options: [
      ['used_memory · maxmemory', '쓰는 양 · 한도 (0 은 한도 없음)'],
      ['noeviction', '가득 차면 쓰기 오류'],
      ['allkeys-lru · volatile-lru', '모든 키 · TTL 있는 키 중 오래 안 쓴 것부터'],
      ['volatile-ttl', 'TTL 있는 키 중 곧 만료될 것부터'],
    ],
    examples: [
      {
        title: '정책 보고 바꾸기',
        setup: ['redis-cli SET tmp:export:1 0123456789012345678901234567890123456789'],
        steps: [
          { cmd: 'redis-cli MEMORY USAGE tmp:export:1', out: '(integer) 108' },
          { cmd: 'redis-cli CONFIG GET maxmemory-policy', out: '1) "maxmemory-policy"\n2) "noeviction"' },
          { cmd: 'redis-cli CONFIG SET maxmemory-policy volatile-lru', out: 'OK' },
          { cmd: 'redis-cli CONFIG GET maxmemory-policy', out: '1) "maxmemory-policy"\n2) "volatile-lru"' },
        ],
      },
    ],
    cautions: ['`maxmemory` 를 올리는 건 서버 메모리가 남을 때만이에요. 넘치면 운영체제가 Redis 를 통째로 죽여요.'],
    chapters: ['redis-memory'],
    seeAlso: ['redis-scan', 'redis-expire'],
    pattern: /redis-cli\b[^|]*\b(INFO|MEMORY|CONFIG)\b/,
  },
  {
    id: 'redis-queue',
    name: 'LMOVE · LPOS',
    summary: '작업 큐: 꺼내면서 처리 중 목록으로 옮기기 · 위치 찾기',
    syntax: ['LMOVE 원본 대상 LEFT|RIGHT LEFT|RIGHT', 'RPOPLPUSH 원본 대상', 'LPOS 키 값 [RANK n] [COUNT n]'],
    body: '`LPOP` 으로 꺼내기만 하면, 처리하다 서버가 죽었을 때 그 작업은 사라져요. `LMOVE` 는 꺼내는 것과 처리 중 목록에 넣는 것을 한 번에 해서, 끝나면 `LREM` 으로 지우고 죽으면 처리 중 목록에서 다시 꺼내요. `LPOS` 는 값이 몇 번째에 있는지 찾아요.',
    options: [
      ['LMOVE a b LEFT RIGHT', 'a 의 앞에서 빼서 b 의 뒤에 넣기'],
      ['RPOPLPUSH a b', 'LMOVE a b RIGHT LEFT 와 같음 (예전 이름)'],
      ['LPOS RANK -1', '뒤에서부터 찾기'],
      ['LPOS COUNT 0', '맞는 위치 전부'],
    ],
    examples: [
      {
        title: '꺼내서 처리 중 목록으로',
        setup: ['redis-cli RPUSH jobs:mail j1 j2 j3'],
        steps: [
          { cmd: 'redis-cli LMOVE jobs:mail jobs:doing LEFT RIGHT', out: '"j1"' },
          { cmd: 'redis-cli LRANGE jobs:doing 0 -1', out: '1) "j1"' },
          { cmd: 'redis-cli LREM jobs:doing 1 j1', out: '(integer) 1' },
          { cmd: 'redis-cli LPOS jobs:mail j3', out: '(integer) 1' },
        ],
      },
    ],
    cautions: ['처리 중 목록을 아무도 안 보면 그것도 쌓여요. 오래 머문 작업을 다시 큐로 돌리는 일도 같이 만들어요.'],
    chapters: ['redis-lock'],
    seeAlso: ['redis-list', 'redis-group'],
    pattern: cli('LMOVE|RPOPLPUSH|LPOS'),
  },
  {
    id: 'redis-group',
    name: 'XGROUP · XREADGROUP · XACK',
    summary: '스트림 컨슈머 그룹: 여러 워커가 나눠 받고, 처리한 건 확인',
    syntax: [
      'XGROUP CREATE 키 그룹 $|0 [MKSTREAM]',
      'XREADGROUP GROUP 그룹 컨슈머 [COUNT n] STREAMS 키 >',
      'XACK 키 그룹 ID [ID …]',
      'XPENDING 키 그룹',
    ],
    body: '스트림에 그룹을 만들면, 같은 그룹의 컨슈머들이 메시지를 하나씩 나눠 받아요(Kafka 의 컨슈머 그룹과 같은 생각). 받은 메시지는 **대기 목록(PEL)** 에 남고, 처리를 마치고 `XACK` 해야 빠져요. 컨슈머가 죽으면 `XPENDING` 으로 남은 걸 보고 `XCLAIM` 으로 다른 컨슈머가 넘겨받아요.',
    options: [
      ['$ · 0', '그룹을 지금부터 · 처음부터 읽게'],
      ['>', '아직 아무에게도 안 간 새 메시지'],
      ['0 (XREADGROUP 에서)', '내가 받고 아직 XACK 안 한 것 다시 읽기'],
      ['XCLAIM 키 그룹 컨슈머 밀리초 ID', '그 시간 넘게 처리 안 된 걸 넘겨받기'],
    ],
    examples: [
      {
        title: '두 워커가 나눠 받고 확인',
        setup: ['redis-cli XADD orders 1-0 item a', 'redis-cli XADD orders 2-0 item b'],
        steps: [
          { cmd: 'redis-cli XGROUP CREATE orders shipping 0', out: 'OK' },
          {
            cmd: "redis-cli XREADGROUP GROUP shipping w1 COUNT 1 STREAMS orders '>'",
            out: '1) 1) "orders"\n   2) 1) 1) "1-0"\n         2) 1) "item"\n            2) "a"',
          },
          {
            cmd: "redis-cli XREADGROUP GROUP shipping w2 COUNT 1 STREAMS orders '>'",
            out: '1) 1) "orders"\n   2) 1) 1) "2-0"\n         2) 1) "item"\n            2) "b"',
          },
          { cmd: 'redis-cli XACK orders shipping 1-0', out: '(integer) 1' },
          {
            cmd: 'redis-cli XPENDING orders shipping',
            out: '1) (integer) 1\n2) "2-0"\n3) "2-0"\n4) 1) 1) "w2"\n      2) "1"',
          },
        ],
      },
    ],
    cautions: [
      '`XACK` 을 잊으면 대기 목록이 끝없이 쌓여요. 처리가 끝난 바로 그 자리에서 확인해요.',
      "터미널에서는 `>` 가 파일로 보내기라서 `'>'` 처럼 따옴표로 감싸요. Redis 콘솔에서는 그냥 `>`.",
    ],
    chapters: ['redis-memory'],
    seeAlso: ['redis-queue', 'redis-memory'],
    pattern: cli('XGROUP|XREADGROUP|XACK|XPENDING|XCLAIM'),
  },
]
