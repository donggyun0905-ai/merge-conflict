import type { Book } from './textbook'

/** 알고리즘 · 자료구조: how to pick a method for a coding test, and why it is fast. Problems: data/swTopics.ts. */
export const algorithmsBook: Book = {
  id: 'algorithms',
  title: '알고리즘 · 자료구조',
  subtitle: '코딩테스트 앱과 함께: 왜 빨라지는지부터',
  skill: 'work',
  chapters: [
    {
      id: 'algo-bigo',
      title: '시간 복잡도: 입력 크기로 방법 고르기',
      blocks: [
        { video: 'algo-bigo' },
        {
          p: '**시간 복잡도**는 입력이 커질 때 일이 얼마나 늘어나는지를 말해요. 몇 초인지가 아니라 **늘어나는 모양**이에요. 입력이 10배가 되면 `O(N)` 은 10배, `O(N²)` 은 100배 일해요.',
        },
        { anim: 'algo-bigo' },
        {
          p: '코딩테스트는 문제에 적힌 **입력 크기**가 힌트예요. Python 은 대략 1초에 천만 번쯤 단순한 계산을 한다고 어림잡고, N 을 넣어 봐요.',
        },
        {
          table: [
            ['N ≤ 10', '모든 순서를 다 해 보기 `O(N!)`, 백트래킹'],
            ['N ≤ 20', '고른다 · 안 고른다 전부 `O(2ᴺ)`'],
            ['N ≤ 1,000', '두 겹 반복문 `O(N²)`, 표를 채우는 DP'],
            ['N ≤ 100,000', '정렬 · 힙 · 이분 탐색 `O(N log N)`'],
            ['N ≤ 1,000,000', '한 번만 훑기 `O(N)`: 투 포인터, 해시, 누적 합'],
          ],
        },
        {
          code: '# 겉으로는 반복문이 하나지만 O(N²) 이에요\nseen = []\nfor x in data:\n    if x in seen:        # 리스트의 in 은 처음부터 다 봐요: O(N)\n        continue\n    seen.append(x)\n\n# 자료구조만 바꾸면 O(N)\nseen = set()\nfor x in data:\n    if x in seen:        # set 의 in 은 거의 한 번에: O(1)\n        continue\n    seen.add(x)',
        },
        {
          list: [
            '`list.pop(0)` · `list.insert(0, x)` 는 뒤를 모두 한 칸씩 옮겨요: `O(N)`. 앞에서 꺼낼 일이 많으면 `deque`',
            '`x in list` 는 `O(N)`, `x in set` · `x in dict` 는 평균 `O(1)`',
            '글자를 `s += "a"` 로 길게 쌓기보다 리스트에 모아 `"".join(…)`',
            '`sorted` 는 `O(N log N)`. 반복문 안에서 매번 정렬하면 N 배가 돼요',
          ],
        },
        {
          warn: '공간도 봐요. 정수 1억 개짜리 리스트는 Python 에서 칸만 800MB 쯤이에요. 시간만 보고 표를 크게 잡으면 메모리 초과가 나요.',
        },
      ],
      check: {
        question: 'N 이 200,000 인 배열에서 답을 구한다. 두 겹 반복문은 400억 번이다. 먼저 떠올릴 만한 것은?',
        choices: [
          '두 겹 반복문을 조금 다듬는다',
          '정렬 뒤 이분 탐색이나 투 포인터',
          '모든 순서를 만들어 본다',
          '재귀를 깊게 쓴다',
        ],
        answer: 1,
        explain:
          '20만이면 O(N log N) 이나 O(N) 이어야 해요. 두 겹 반복문은 아무리 다듬어도 늘어나는 모양이 그대로예요.',
      },
    },
    {
      id: 'algo-hash',
      title: '해시: 세기 · 찾기 · 짝 맞추기',
      blocks: [
        { video: 'algo-hash' },
        {
          p: '**해시 표**는 값을 숫자로 바꿔 (해시) 몇 번 칸인지 바로 계산해요. 처음부터 찾지 않으니 데이터가 많아져도 찾는 시간이 거의 그대로예요. Python 의 `dict` 와 `set` 이 해시 표예요.',
        },
        { anim: 'algo-hash' },
        {
          code: 'from collections import Counter, defaultdict\n\nlogs = ["강남", "판교", "강남", "잠실", "강남"]\ncount = Counter(logs)\nprint(count.most_common(1))          # [(\'강남\', 3)]\n\nby_first = defaultdict(list)         # 없는 키는 빈 리스트로 시작\nfor name in logs:\n    by_first[name[0]].append(name)\nprint(len(by_first["강"]))            # 3',
        },
        {
          p: '**합이 S 인 두 수 찾기**: 두 겹 반복문은 모든 짝을 봐요. 해시를 쓰면 "내 짝 (`S - x`) 을 본 적 있나" 만 물어보면 돼요. 이미 본 것을 **기억해서** 다시 찾지 않는 거예요.',
        },
        {
          code: 'def two_sum(nums, target):\n    seen = {}                        # 값 -> 위치\n    for i, x in enumerate(nums):\n        if target - x in seen:\n            return [seen[target - x], i]\n        seen[x] = i\n    return []\n\nprint(two_sum([3, 8, 5, 2], 7))      # [2, 3]',
        },
        {
          table: [
            ['해시 (`dict` · `set`)', '있나 없나, 몇 개인가. 평균 `O(1)`. 순서로 찾기는 못 해요'],
            ['정렬한 배열 + 이분 탐색', '범위 · 가장 가까운 값. `O(log N)`. 넣고 빼기는 느려요'],
            ['트리 (DB 인덱스)', '찾기 · 범위 · 넣고 빼기가 모두 `O(log N)`'],
          ],
        },
        {
          p: '**충돌**은 다른 값이 같은 칸에 걸리는 거예요. 그 칸에서만 몇 개를 비교해요. 칸이 차면 표를 늘려 다시 나눠 담아서, 한 칸에 몰리지 않게 해요.',
        },
        {
          warn: "리스트는 바뀔 수 있어서 `dict` 의 키나 `set` 의 원소가 될 수 없어요 (`unhashable type: 'list'`). 좌표는 튜플 `(r, c)` 로 넣어요.",
        },
      ],
      check: {
        question: '방문한 사용자 id 100만 개 가운데 어떤 id 가 있는지 10만 번 물어본다. 알맞은 자료구조는?',
        choices: ['리스트', '집합 (set)', '스택', '정렬 안 한 튜플'],
        answer: 1,
        explain: '집합은 한 번 묻는 데 평균 O(1) 이에요. 리스트면 물을 때마다 최대 100만 개를 봐서 1000억 번이 돼요.',
      },
    },
    {
      id: 'algo-stack-queue',
      title: '스택과 큐: 나중 것부터, 먼저 것부터',
      blocks: [
        { video: 'algo-stack-queue' },
        {
          p: '**스택**은 마지막에 넣은 것을 먼저 꺼내요 (쌓인 접시). **큐**는 먼저 넣은 것을 먼저 꺼내요 (줄 서기). 어느 쪽인지는 문제가 "가장 **최근** 것" 을 찾는지 "**기다린** 순서" 를 찾는지로 갈려요.',
        },
        { anim: 'algo-stack-queue' },
        {
          table: [
            ['스택: `list` 의 `append` · `pop`', '괄호 짝, 되돌리기 (Ctrl+Z), 함수 호출, DFS'],
            ['큐: `deque` 의 `append` · `popleft`', '작업 대기열, BFS, 최근 N개만 유지'],
          ],
        },
        {
          code: 'from collections import deque\n\nq = deque(["a", "b"])\nq.append("c")\nprint(q.popleft())                   # a\n\nlast3 = deque(maxlen=3)              # 넘치면 앞에서 저절로 빠져요\nfor x in range(5):\n    last3.append(x)\nprint(list(last3))                   # [2, 3, 4]',
        },
        {
          p: '**기다리는 것들의 스택 (단조 스택)**: "다음으로 더 큰 값은 언제 나오나" 같은 문제예요. 답을 못 찾은 것을 쌓아 두고, 더 큰 값이 오면 꺼내면서 답을 채워요. 모든 값이 **한 번 들어가고 한 번 나오니** 두 겹 반복문처럼 보여도 `O(N)` 이에요.',
        },
        {
          code: 'def next_greater(a):\n    answer, waiting = [0] * len(a), []\n    for i, v in enumerate(a):\n        while waiting and a[waiting[-1]] < v:\n            j = waiting.pop()\n            answer[j] = i - j\n        waiting.append(i)\n    return answer\n\nprint(next_greater([30, 32, 28, 25, 29, 40]))   # [1, 4, 2, 1, 1, 0]',
        },
        {
          warn: '빈 스택에서 `pop()` 하면 `IndexError: pop from empty list` 예요. 꺼내기 전에 `if stack:` 을 먼저 봐요. 끝났을 때 스택에 **남은 것**도 꼭 확인해요 (안 닫힌 괄호).',
        },
        { tip: '연습: 코딩테스트 앱의 "설정 파일 괄호 검사", "다음으로 더 붐비는 시각".' },
      ],
      check: {
        question: '`{[()]}` 는 맞고 `([)]` 는 틀리다. 짝을 검사할 때 스택을 쓰는 이유는?',
        choices: [
          '괄호 수를 세기 쉬워서',
          '가장 나중에 연 괄호가 가장 먼저 닫혀야 하니까',
          '큐보다 메모리를 적게 써서',
          '정렬이 필요해서',
        ],
        answer: 1,
        explain:
          '`([)]` 는 개수만 세면 맞아 보여요. 닫는 괄호가 바로 직전에 연 것과 짝인지 봐야 하니 "나중 것부터" 꺼내는 스택이에요.',
      },
    },
    {
      id: 'algo-heap',
      title: '정렬과 힙: 가장 작은 것을 계속 꺼내기',
      blocks: [
        { video: 'algo-heap' },
        {
          p: '한 번 줄 세우고 끝이면 **정렬**이면 돼요. 넣고 빼는 중간중간 **가장 작은 것**이 필요하면 **힙**이에요. 힙은 전부 줄 세우지 않고 "부모가 자식보다 작다" 만 지켜서, 넣고 빼는 데 `O(log N)` 만 들어요.',
        },
        { anim: 'algo-heap' },
        {
          code: 'import heapq\n\nheap = []\nfor job in [(3, "정산"), (1, "알림"), (2, "백업")]:\n    heapq.heappush(heap, job)        # (우선순위, 이름)\nprint(heapq.heappop(heap))           # (1, \'알림\')\n\nprint(heapq.nlargest(2, [5, 9, 1, 7]))   # [9, 7]',
        },
        {
          table: [
            ['매번 `sort()` 하고 맨 앞 꺼내기', '꺼낼 때마다 다시 줄 세우기. N번이면 느려요'],
            ['매번 `min()` 으로 찾기', '꺼낼 때마다 전부 보기 `O(N)`'],
            ['힙', '꺼낼 때마다 `O(log N)`. 100만 개라도 스무 번쯤'],
          ],
        },
        {
          p: '**100만 개에서 큰 것 10개**: 전부 정렬하지 않아도 돼요. 크기 10짜리 힙만 들고 다니며, 새 값이 힙의 가장 작은 값보다 크면 바꿔요. 메모리는 10칸이면 돼서, 끝없이 들어오는 스트림에도 쓸 수 있어요.',
        },
        {
          code: '# 기준 여러 개로 정렬: 점수는 높은 순, 같으면 이름순\nrows = [("bora", 80), ("ana", 90), ("cho", 80)]\nrows.sort(key=lambda r: (-r[1], r[0]))\nprint(rows)      # [(\'ana\', 90), (\'bora\', 80), (\'cho\', 80)]',
        },
        {
          warn: 'Python 의 힙은 **작은 것부터**만 있어요. 큰 것부터 꺼내려면 `-x` 로 넣고 꺼낼 때 다시 부호를 바꿔요. 힙 리스트를 그대로 출력하면 정렬돼 보이지 않는 게 맞아요. 맨 앞만 가장 작아요.',
        },
        { tip: '연습: 코딩테스트 앱의 "배치 워커 줄 세우기".' },
      ],
      check: {
        question: '끝없이 들어오는 요청 가운데 지금까지 가장 느린 요청 100개를 늘 알고 싶다. 알맞은 방법은?',
        choices: [
          '모두 저장해 두고 볼 때마다 정렬한다',
          '크기 100인 최소 힙을 두고, 맨 앞보다 느리면 바꾼다',
          '큐에 최근 100개만 둔다',
          '해시에 모두 센다',
        ],
        answer: 1,
        explain: '힙의 맨 앞이 "100등" 이에요. 새 요청은 100등과만 비교하면 돼요. 메모리는 늘 100칸이에요.',
      },
    },
    {
      id: 'algo-two-pointers',
      title: '투 포인터와 누적 합: 구간을 다시 더하지 않기',
      blocks: [
        { video: 'algo-two-pointers' },
        {
          p: '연속 구간 문제를 그대로 풀면 시작 · 끝을 모두 정하고 그때마다 더해요. 하지만 구간을 한 칸 옮기면 **대부분은 그대로**예요. 들어온 것만 더하고 나간 것만 빼면 돼요.',
        },
        { anim: 'algo-two-pointers' },
        {
          code: 'def shortest(a, s):\n    """합이 s 이상인 가장 짧은 구간의 길이 (값은 모두 양수)"""\n    best, left, total = len(a) + 1, 0, 0\n    for right, v in enumerate(a):\n        total += v                   # 오른쪽 넓히기\n        while total >= s:            # 되는 동안 왼쪽 줄이기\n            best = min(best, right - left + 1)\n            total -= a[left]\n            left += 1\n    return best if best <= len(a) else 0\n\nprint(shortest([2, 3, 1, 2, 4, 3], 7))   # 2',
        },
        {
          p: '**왜 `O(N)` 인가요?** `while` 이 안에 있어도 `left` 는 **앞으로만** 가요. 전체를 통틀어 N번 넘게 움직일 수 없으니 합쳐서 2N 번이에요.',
        },
        {
          p: '**누적 합**은 구간 합을 여러 번 물어볼 때예요. 앞에서부터 더한 값을 적어 두면, 어떤 구간이든 **뺄셈 한 번**이에요.',
        },
        {
          code: 'from itertools import accumulate\n\nrides = [4, 2, 7, 1, 5]\nprefix = [0, *accumulate(rides)]     # [0, 4, 6, 13, 14, 19]\nprint(prefix[4] - prefix[1])         # 2 + 7 + 1 = 10',
        },
        {
          table: [
            ['투 포인터', '조건에 맞는 가장 짧은 · 긴 구간. 값이 **양수**이거나 조건이 한쪽으로만 바뀔 때'],
            ['누적 합', '값이 안 바뀌는 배열에 구간 합을 여러 번 물을 때'],
            ['누적 합 + 해시', '음수가 섞였는데 "합이 정확히 K 인 구간 수" 를 셀 때'],
          ],
        },
        {
          warn: '값에 **음수가 있으면** 이 투 포인터는 틀려요. 오른쪽을 넓혔는데 합이 줄 수 있어서, 왼쪽을 언제 당길지 알 수 없어요.',
        },
        { tip: '연습: 코딩테스트 앱의 "가장 짧은 폭주 구간".' },
      ],
      check: {
        question: '합이 S 이상인 가장 짧은 구간을 투 포인터로 찾는다. 이 방법이 맞으려면 꼭 필요한 조건은?',
        choices: ['배열이 정렬돼 있다', '값이 모두 양수다', 'N 이 짝수다', '값이 모두 다르다'],
        answer: 1,
        explain:
          '양수라야 넓히면 커지고 줄이면 작아져요. 그래야 지나온 왼쪽을 다시 볼 필요가 없어요. 정렬은 필요 없고, 하면 연속 구간이 망가져요.',
      },
    },
    {
      id: 'algo-binary-search',
      title: '이분 탐색: 답을 반으로 좁히기',
      blocks: [
        { video: 'algo-binary-search' },
        {
          p: '정렬된 곳에서 가운데를 보면 **절반을 버릴 수 있어요**. 100만 개도 스무 번이면 끝나요. 더 중요한 쓰임은 배열이 아니라 **답의 범위**를 반으로 줄이는 거예요.',
        },
        { anim: 'algo-binary-search' },
        {
          code: 'from bisect import bisect_left, bisect_right\n\ntimes = [3, 5, 5, 5, 9]\nprint(bisect_left(times, 5))                            # 1  처음 5 의 자리\nprint(bisect_right(times, 5) - bisect_left(times, 5))   # 3  5 의 개수',
        },
        {
          p: '**답을 찍고 물어보기**: "D일 안에 끝나는 가장 작은 처리량" 을 바로 구하기는 어려워요. 하지만 "처리량이 X 면 되나?" 는 쉬워요. X 가 커지면 **안 됨 … 안 됨, 됨 … 됨** 으로 딱 한 번 바뀌니까, 그 경계를 이분 탐색으로 찾아요.',
        },
        {
          code: 'def days_needed(files, cap):\n    days, today = 1, 0\n    for f in files:\n        if today + f > cap:\n            days, today = days + 1, 0\n        today += f\n    return days\n\nfiles, limit = [7, 2, 5, 10, 8], 3\nlo, hi = max(files), sum(files)      # 답이 있을 수 있는 범위\nwhile lo < hi:\n    mid = (lo + hi) // 2\n    if days_needed(files, mid) <= limit:\n        hi = mid                     # 된다: 더 작은 것도 되나?\n    else:\n        lo = mid + 1                 # 안 된다: mid 는 답이 아니다\nprint(lo)                            # 14',
        },
        {
          list: [
            '**무엇을 묻나**: 되는지 안 되는지로 답할 수 있는 질문 만들기',
            '**한 번만 바뀌나**: 되는 값보다 큰 값은 모두 되어야 해요',
            '**범위**: 가장 작은 답 · 가장 큰 답',
            '**줄이기**: `hi = mid` 와 `lo = mid + 1` 을 짝으로. 둘 다 `mid` 로 두면 끝나지 않아요',
          ],
          ordered: true,
        },
        {
          p: '실무에서도 같아요. 커밋 1,000개 중 어디서 고장 났는지 찾는 `git bisect` 는 "이 커밋에서 되나?" 를 열 번만 물어요.',
        },
        { tip: '연습: 코딩테스트 앱의 "하루 처리량 정하기".' },
      ],
      check: {
        question: '`while lo < hi` 에서 `mid = (lo + hi) // 2` 이고, 안 될 때 `lo = mid` 로 썼다. 무슨 일이 생기나?',
        choices: [
          '답이 1 작게 나온다',
          'lo 와 hi 가 1 차이일 때 범위가 줄지 않아 끝나지 않는다',
          '아무 문제 없다',
          '배열 범위를 벗어난다',
        ],
        answer: 1,
        explain:
          'lo = 4, hi = 5 면 mid 는 4 예요. lo = mid 는 그대로 4 라서 영원히 돌아요. mid 가 안 됐으니 mid + 1 부터 봐야 해요.',
      },
    },
    {
      id: 'algo-graph',
      title: '그래프 탐색: BFS · DFS · 다익스트라',
      blocks: [
        { video: 'algo-graph' },
        {
          p: '지도, 회선, 작업 순서처럼 **무엇이 무엇과 이어졌나**는 모두 그래프예요. **BFS** 는 가까운 곳부터 물결처럼 번지고, **DFS** 는 한 길을 끝까지 갔다가 돌아와요.',
        },
        { anim: 'algo-graph' },
        {
          table: [
            ['BFS (큐)', '이동 비용이 모두 같을 때 **최단 거리**. 격자 미로'],
            ['DFS (스택 · 재귀)', '이어진 덩어리 세기, 모든 길 훑기, 순환 찾기'],
            ['다익스트라 (힙)', '비용이 **다를 때** 최단 거리. 음수 비용은 안 돼요'],
            ['위상 정렬', '먼저 할 일이 정해진 작업의 순서 (Airflow DAG)'],
            ['유니온 파인드', '묶음을 합치기만 하며 "이어졌나?" 를 자주 물을 때'],
          ],
        },
        {
          code: 'from collections import deque\n\ndef bfs(grid, start, goal):\n    n, m = len(grid), len(grid[0])\n    dist = {start: 0}                # 방문 표시와 거리를 한 번에\n    q = deque([start])\n    while q:\n        r, c = q.popleft()\n        if (r, c) == goal:\n            return dist[(r, c)]\n        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n            nr, nc = r + dr, c + dc\n            if 0 <= nr < n and 0 <= nc < m and grid[nr][nc] != "#" and (nr, nc) not in dist:\n                dist[(nr, nc)] = dist[(r, c)] + 1\n                q.append((nr, nc))\n    return -1\n\nprint(bfs(["..#", "#..", "..."], (0, 0), (2, 0)))   # 4',
        },
        {
          p: '**왜 BFS 가 최단인가요?** 거리 1 인 곳을 모두 본 뒤에야 거리 2 를 봐요. 그래서 어떤 칸에 **처음 닿은 순간**이 가장 짧은 길이에요. 회선마다 비용이 다르면 이 말이 깨져요. 두 번 갈아타는 길이 더 쌀 수 있으니, 지금까지의 비용이 가장 작은 곳부터 꺼내는 다익스트라를 써요.',
        },
        {
          warn: '방문 표시는 큐에서 **꺼낼 때가 아니라 넣을 때** 해요. 꺼낼 때 하면 같은 칸이 여러 번 들어가서 느려지고 메모리가 터져요.',
        },
        {
          warn: 'Python 의 재귀는 기본 1,000번쯤에서 멈춰요 (`RecursionError`). 큰 격자의 DFS 는 스택을 직접 쓰거나 BFS 로 바꿔요.',
        },
        {
          tip: '연습: 코딩테스트 앱의 "장애 구역 세기", "케이블 최단 경로", "지연이 가장 적은 길", "언제 모두 이어지나".',
        },
      ],
      check: {
        question: '서버 사이 회선마다 지연 시간이 다르다. 지연 합이 가장 작은 길을 BFS 로 찾으면 틀리는 이유는?',
        choices: [
          'BFS 는 순환이 있으면 못 쓴다',
          'BFS 는 거친 회선 수가 가장 적은 길을 찾기 때문이다',
          'BFS 는 격자에서만 된다',
          'BFS 는 너무 느리다',
        ],
        answer: 1,
        explain: '회선 하나에 100ms 보다 세 번 거쳐 10ms 씩이 더 빨라요. 비용이 다르면 다익스트라예요.',
      },
    },
    {
      id: 'algo-backtrack',
      title: '완전 탐색과 백트래킹: 다 해 보되 일찍 접기',
      blocks: [
        { video: 'algo-backtrack' },
        {
          p: '입력이 작으면 **모든 경우를 다 해 보는 것**이 가장 확실해요. **백트래킹**은 하나 고르고, 더 내려가고, 돌아오면 **고른 것을 되돌려요**. 이미 가망이 없으면 그 아래는 통째로 건너뛰어요 (가지치기).',
        },
        { anim: 'algo-backtrack' },
        {
          code: 'def assign(cost):\n    n, best = len(cost), float("inf")\n    used = [False] * n\n    def go(i, total):\n        nonlocal best\n        if total >= best:            # 가지치기: 이미 졌다\n            return\n        if i == n:\n            best = total\n            return\n        for j in range(n):\n            if not used[j]:\n                used[j] = True       # 고르고\n                go(i + 1, total + cost[i][j])\n                used[j] = False      # 되돌리기\n    go(0, 0)\n    return best\n\nprint(assign([[4, 2, 8], [4, 3, 7], [3, 1, 6]]))   # 12',
        },
        {
          table: [
            ['`product(a, repeat=k)`', '중복해서 고르기. 방향 4개를 10번이면 `4¹⁰` = 약 105만'],
            ['`permutations(a, k)`', '순서 있게 고르기. 8명 줄 세우기 = 40,320'],
            ['`combinations(a, k)`', '순서 없이 고르기. 64곳 중 3곳 = 41,664'],
            ['직접 재귀', '중간에 접을 수 있을 때 (가지치기)'],
          ],
        },
        {
          p: '**먼저 세어 보세요.** 경우의 수 × 한 번 확인하는 비용이 천만 근처면 다 해 봐도 돼요. 삼성 SW역량테스트의 시뮬레이션 문제는 입력을 작게 줘서 이렇게 풀 수 있는 경우가 많아요.',
        },
        {
          warn: '격자를 바꿔 가며 해 볼 때 **되돌리기를 빠뜨리는 것**이 가장 흔한 실수예요. 고른 직후의 줄과 되돌리는 줄을 늘 짝으로 써요. `grid.copy()` 는 바깥 껍질만 복사하니 `[row[:] for row in grid]` 로 해요.',
        },
        { tip: '연습: 코딩테스트 앱의 "야간 작업 배정", "장애 전파 막기".' },
      ],
      check: {
        question: '백트래킹에서 재귀 호출 뒤에 `used[j] = False` 를 빠뜨렸다. 어떤 일이 생기나?',
        choices: [
          '조금 느려질 뿐이다',
          '처음 한 갈래만 끝까지 가고, 다른 갈래에서는 고를 것이 없다',
          '같은 답이 두 번 나온다',
          '무한히 돈다',
        ],
        answer: 1,
        explain: '한 번 쓴 것이 영원히 쓴 것으로 남아요. 다른 순서를 해 보려면 돌아올 때 원래대로 돌려놔야 해요.',
      },
    },
    {
      id: 'algo-dp',
      title: '동적 계획법 (DP): 한 번 구한 답은 적어 두기',
      blocks: [
        { video: 'algo-dp' },
        {
          p: '**DP** 는 큰 문제를 작은 문제로 나누고, 작은 문제의 답을 **적어 두고 다시 쓰는** 방법이에요. 같은 계산을 되풀이하지 않으니, 갈래가 2배씩 늘던 것이 표의 칸 수만큼으로 줄어요.',
        },
        { anim: 'algo-dp' },
        {
          list: [
            '**칸의 뜻** 정하기: `best[j]` = 시간 j 까지 썼을 때 최대 가치',
            '**앞 칸에서 오는 식** 세우기: 이 배치를 안 돌림 · 돌림 중 큰 것',
            '**시작값** 채우기: 아무것도 안 하면 0',
            '**채우는 순서** 정하기: 필요한 칸이 먼저 채워지게',
          ],
          ordered: true,
        },
        {
          code: '# 배치마다 한 번만, 시간 7분 안에 가치 최대로\njobs = [(6, 13), (4, 8), (3, 6), (5, 12)]   # (시간, 가치)\nlimit = 7\nbest = [0] * (limit + 1)\nfor time, value in jobs:\n    for j in range(limit, time - 1, -1):     # 큰 쪽부터\n        best[j] = max(best[j], best[j - time] + value)\nprint(best[limit])                           # 14',
        },
        {
          p: '**왜 큰 쪽부터인가요?** 작은 쪽부터 채우면 방금 이 배치를 넣은 칸을 다시 읽어서 **같은 배치를 두 번** 넣게 돼요. 몇 번이든 써도 되는 문제 (동전) 라면 거꾸로 작은 쪽부터가 맞아요.',
        },
        {
          table: [
            ['그리디', '눈앞에서 가장 좋은 것만 고르기. 빠르지만 늘 맞지는 않아요'],
            ['완전 탐색', '다 해 보기. 맞지만 갈래가 많으면 느려요'],
            ['DP', '다 해 보되 같은 상태는 한 번만. **상태 수**가 표에 들어갈 만큼일 때'],
          ],
        },
        {
          code: '# 재귀에 메모를 붙여도 DP 예요\nfrom functools import cache\n\n@cache\ndef ways(n):                                 # 1칸 · 2칸씩 n칸 오르는 방법\n    return 1 if n <= 1 else ways(n - 1) + ways(n - 2)\n\nprint(ways(50))                              # 20365011074',
        },
        {
          warn: '가치가 큰 것부터, 시간이 짧은 것부터 고르는 방법은 이 문제에서 틀릴 수 있어요. 위에서 가치 13 (6분) 을 먼저 고르면 13 에서 끝나지만, 8 + 6 = 14 가 더 커요.',
        },
        { tip: '연습: 코딩테스트 앱의 "밤사이 돌릴 배치 고르기", "오타 거리 재기".' },
      ],
      check: {
        question: '물건을 한 번씩만 넣는 배낭 문제를 한 줄짜리 표로 푼다. 용량을 작은 쪽부터 채우면?',
        choices: ['더 빨라진다', '같은 물건을 여러 번 넣은 답이 나온다', '늘 0 이 나온다', '표가 넘친다'],
        answer: 1,
        explain:
          '작은 칸에 이 물건을 넣은 뒤 큰 칸이 그 값을 다시 읽어서 또 넣어요. 큰 쪽부터 채우면 아직 안 바뀐 칸을 읽어요.',
      },
    },
  ],
}
