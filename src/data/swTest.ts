import { swTopics } from './swTopics'

/**
 * SW역량테스트 연습실: 삼성 SW역량테스트처럼 표준 입력을 읽고 표준 출력에 답을 쓰는 문제 (SW Expert Academy 형식:
 * 첫 줄 T, 답은 `#번호 답`). 채점은 Python (Pyodide) 으로 케이스마다 `#번호` 덩어리를 비교해요.
 * 숨은 입력은 무작위로 만들고 출력은 모범 답안으로 구했고, 테스트 (swTest.test.ts) 가 모범 답안을 다시 돌려 확인해요.
 */

export type SwKind = 'impl' | 'sim' | 'graph' | 'backtrack' | 'ds' | 'range' | 'dp'

export interface SwFile {
  input: string
  output: string
}

export interface SwProblem {
  id: string
  kind: SwKind
  level: 'easy' | 'medium' | 'hard'
  title: string
  statement: string
  /** "- " lines. */
  input: string
  output: string
  /** Shown only when the player opens it. */
  tip: string
  sample: SwFile
  /** Graded only. Each file holds several test cases. */
  hidden: SwFile[]
  reference: string
}

export const swKindName: Record<SwKind, string> = {
  impl: '구현',
  sim: '시뮬레이션',
  graph: 'BFS · 그래프',
  backtrack: '백트래킹',
  ds: '스택 · 힙',
  range: '투 포인터 · 이분 탐색',
  dp: 'DP',
}

/** The code a new problem starts with: read T, answer each case as `#t answer`. */
export const swTemplate =
  'import sys\ninput = sys.stdin.readline\n\nT = int(input())\nfor t in range(1, T + 1):\n    # 여기에 한 케이스를 읽고 풀어요\n    answer = 0\n    print(f"#{t} {answer}")\n'

export const swProblems: SwProblem[] = [
  {
    id: 'rotate-rack',
    kind: 'impl',
    level: 'easy',
    title: '서버 랙 지도 돌리기',
    statement:
      '데이터센터 바닥 지도는 N×N 숫자 격자예요. 공사 때문에 지도를 **시계 방향으로 90도** 돌려서 다시 붙여야 해요.\n돌린 지도를 출력하세요.',
    input: '- 첫 줄에 테스트 케이스 수 T\n- 각 케이스: 첫 줄에 N (2 ≤ N ≤ 10), 다음 N줄에 숫자 N개씩 (공백으로 구분)',
    output: '- 각 케이스마다 `#번호` 한 줄, 그다음 돌린 지도 N줄 (숫자는 공백 한 칸으로 구분)',
    tip: '새 격자의 r행 c열은 원래 격자의 (N-1-c)행 r열이에요. 2중 반복문 하나면 돼요.',
    sample: { input: '2\n3\n1 2 3\n4 5 6\n7 8 9\n2\n0 1\n2 3\n', output: '#1\n7 4 1\n8 5 2\n9 6 3\n#2\n2 0\n3 1\n' },
    hidden: [
      {
        input:
          '5\n4\n2 6 0 1\n8 1 5 9\n0 8 3 0\n1 6 6 1\n3\n1 8 6\n0 9 1\n3 9 0\n6\n9 6 0 3 0 8\n2 4 6 2 8 1\n9 4 8 2 1 9\n9 3 5 1 8 1\n9 0 9 3 7 8\n6 5 7 9 7 5\n4\n3 2 3 1\n9 4 8 7\n5 7 4 9\n1 1 8 6\n3\n5 2 7\n6 0 1\n8 9 5\n',
        output:
          '#1\n1 0 8 2\n6 8 1 6\n6 3 5 0\n1 0 9 1\n#2\n3 0 1\n9 9 8\n0 1 6\n#3\n6 9 9 9 2 9\n5 0 3 4 4 6\n7 9 5 8 6 0\n9 3 1 2 2 3\n7 7 8 1 8 0\n5 8 1 9 1 8\n#4\n1 5 9 3\n1 7 4 2\n8 4 8 3\n6 9 7 1\n#5\n8 6 5\n9 0 2\n5 1 7\n',
      },
      {
        input:
          '5\n4\n5 9 7 9\n7 1 1 4\n7 1 0 4\n9 7 4 6\n4\n0 7 5 2\n9 1 7 0\n3 4 2 3\n6 6 7 1\n3\n7 6 8\n4 2 6\n8 4 6\n4\n6 3 2 1\n2 2 3 3\n0 7 9 2\n4 4 0 2\n5\n8 5 9 9 5\n2 8 9 0 7\n8 6 6 6 6\n1 7 6 0 3\n1 3 7 2 1\n',
        output:
          '#1\n9 7 7 5\n7 1 1 9\n4 0 1 7\n6 4 4 9\n#2\n6 3 9 0\n6 4 1 7\n7 2 7 5\n1 3 0 2\n#3\n8 4 7\n4 2 6\n6 6 8\n#4\n4 0 2 6\n4 7 2 3\n0 9 3 2\n2 2 3 1\n#5\n1 1 8 2 8\n3 7 6 8 5\n7 6 6 9 9\n2 0 6 0 9\n1 3 6 7 5\n',
      },
    ],
    reference:
      'import sys\ninput = sys.stdin.readline\n\nT = int(input())\nfor t in range(1, T + 1):\n    n = int(input())\n    grid = [input().split() for _ in range(n)]\n    rotated = [[grid[n - 1 - c][r] for c in range(n)] for r in range(n)]\n    print(f"#{t}")\n    for row in rotated:\n        print(" ".join(row))\n',
  },
  {
    id: 'cleaning-robot',
    kind: 'sim',
    level: 'medium',
    title: '서버실 청소 로봇',
    statement:
      'N×M 서버실에 청소 로봇이 있어요. 칸은 0 (빈 바닥) 또는 1 (서버 랙)이고, 가장자리는 모두 랙이에요.\n로봇은 (r, c) 칸에서 방향 d 를 보고 시작해요 (0 북, 1 동, 2 남, 3 서). 다음을 반복해요.\n- 1. 지금 칸이 아직 청소 안 됐으면 청소해요\n- 2. 왼쪽으로 90도 돌아요. 앞 칸이 청소 안 된 빈 바닥이면 한 칸 전진하고 1번으로 가요\n- 3. 그렇지 않으면 2번을 반복해요. 네 방향을 다 돌아도 갈 곳이 없으면, 보는 방향은 그대로 두고 한 칸 뒤로 가서 2번으로 가요\n- 4. 뒤가 랙이라 뒤로 갈 수 없으면 멈춰요\n로봇이 청소한 칸 수를 출력하세요.',
    input: '- 첫 줄에 T\n- 각 케이스: 첫 줄에 N M (3 ≤ N, M ≤ 50), 둘째 줄에 r c d, 다음 N줄에 0 또는 1 이 M개씩',
    output: '- 각 케이스마다 `#번호 청소한칸수`',
    tip: '문제를 그대로 옮기는 "구현" 문제예요. 방향 배열 DR · DC 를 북 · 동 · 남 · 서 순서로 두면 왼쪽 회전은 (d + 3) % 4, 뒤는 (r - DR[d], c - DC[d]) 예요.',
    sample: {
      input: '2\n3 3\n1 1 0\n1 1 1\n1 0 1\n1 1 1\n5 5\n1 1 0\n1 1 1 1 1\n1 0 0 0 1\n1 0 1 0 1\n1 0 0 0 1\n1 1 1 1 1\n',
      output: '#1 1\n#2 8\n',
    },
    hidden: [
      {
        input:
          '5\n6 8\n3 4 2\n1 1 1 1 1 1 1 1\n1 1 1 1 1 0 1 1\n1 0 0 1 0 0 0 1\n1 1 0 0 0 0 1 1\n1 1 0 0 0 1 1 1\n1 1 1 1 1 1 1 1\n5 9\n3 5 3\n1 1 1 1 1 1 1 1 1\n1 0 1 0 0 0 0 0 1\n1 0 1 0 0 0 0 0 1\n1 0 0 0 0 0 0 0 1\n1 1 1 1 1 1 1 1 1\n6 9\n4 4 2\n1 1 1 1 1 1 1 1 1\n1 1 1 0 0 0 0 0 1\n1 0 0 0 0 0 0 1 1\n1 0 0 0 0 0 0 0 1\n1 1 0 0 0 0 0 1 1\n1 1 1 1 1 1 1 1 1\n4 9\n2 6 1\n1 1 1 1 1 1 1 1 1\n1 0 0 0 0 1 1 1 1\n1 0 0 1 0 0 0 0 1\n1 1 1 1 1 1 1 1 1\n4 4\n1 1 3\n1 1 1 1\n1 0 0 1\n1 1 0 1\n1 1 1 1\n',
        output: '#1 6\n#2 14\n#3 10\n#4 9\n#5 3\n',
      },
      {
        input:
          '5\n5 5\n2 2 3\n1 1 1 1 1\n1 1 0 0 1\n1 0 0 0 1\n1 0 1 0 1\n1 1 1 1 1\n8 5\n3 3 0\n1 1 1 1 1\n1 0 0 1 1\n1 0 1 1 1\n1 0 1 0 1\n1 0 0 0 1\n1 0 0 0 1\n1 1 0 0 1\n1 1 1 1 1\n4 8\n1 6 2\n1 1 1 1 1 1 1 1\n1 0 1 0 1 0 0 1\n1 0 1 0 0 0 0 1\n1 1 1 1 1 1 1 1\n8 5\n4 3 3\n1 1 1 1 1\n1 0 1 1 1\n1 0 1 0 1\n1 1 0 0 1\n1 0 1 0 1\n1 0 1 0 1\n1 0 0 0 1\n1 1 1 1 1\n5 9\n1 1 1\n1 1 1 1 1 1 1 1 1\n1 0 1 0 0 0 1 0 1\n1 0 1 0 0 1 0 0 1\n1 0 1 0 0 0 1 0 1\n1 1 1 1 1 1 1 1 1\n',
        output: '#1 4\n#2 7\n#3 7\n#4 7\n#5 3\n',
      },
    ],
    reference:
      'import sys\ninput = sys.stdin.readline\n\nDR = [-1, 0, 1, 0]  # 0 북, 1 동, 2 남, 3 서\nDC = [0, 1, 0, -1]\n\nT = int(input())\nfor t in range(1, T + 1):\n    n, m = map(int, input().split())\n    r, c, d = map(int, input().split())\n    room = [list(map(int, input().split())) for _ in range(n)]\n    clean = [[False] * m for _ in range(n)]\n    count = 0\n    while True:\n        if not clean[r][c]:\n            clean[r][c] = True\n            count += 1\n        moved = False\n        for _ in range(4):\n            d = (d + 3) % 4  # 왼쪽으로 돌기\n            nr, nc = r + DR[d], c + DC[d]\n            if room[nr][nc] == 0 and not clean[nr][nc]:\n                r, c = nr, nc\n                moved = True\n                break\n        if moved:\n            continue\n        br, bc = r - DR[d], c - DC[d]\n        if room[br][bc] == 1:\n            break\n        r, c = br, bc\n    print(f"#{t} {count}")\n',
  },
  {
    id: 'cable-maze',
    kind: 'graph',
    level: 'medium',
    title: '케이블 최단 경로',
    statement:
      'N×M 데이터센터 바닥에 케이블을 깔아요. `S` 에서 `E` 까지, 상하좌우로만 한 칸씩 움직이고 `#` (기둥)은 지날 수 없어요.\n필요한 최소 이동 칸 수를 출력하세요. 갈 수 없으면 -1 이에요.',
    input: '- 첫 줄에 T\n- 각 케이스: 첫 줄에 N M (2 ≤ N, M ≤ 100), 다음 N줄에 `.` `#` `S` `E` 로 된 M글자',
    output: '- 각 케이스마다 `#번호 최소칸수`',
    tip: '가중치 없는 최단 거리는 BFS 예요. collections.deque 로 큐를 만들고, 방문 표시는 큐에 넣을 때 해요.',
    sample: { input: '2\n3 4\nS..#\n.#..\n...E\n2 3\nS#E\n.#.\n', output: '#1 5\n#2 -1\n' },
    hidden: [
      {
        input:
          '5\n5 9\n#...##...\n##.S#...#\n.#.....##\n.####E...\n..#.###..\n6 4\n.#..\n....\n....\n....\nS##.\n#E#.\n5 7\n#..#.#.\n..E...#\n...#.##\n#.##.#.\n...S...\n5 8\n.#......\n....#SE.\n..##....\n##.##.#.\n.#.....#\n8 8\n.S......\n###...##\n#.......\n#.#..#..\n..##.E.#\n..#....#\n..##...#\n...#..#.\n',
        output: '#1 4\n#2 -1\n#3 6\n#4 1\n#5 8\n',
      },
      {
        input:
          '5\n5 5\n#..#.\n...#.\n.#.E.\n...#.\n...S#\n6 7\n...#.#.\n.E..#..\n..###..\n#.S.###\n.###...\n.....##\n8 7\n...#...\n....#..\n.S.#...\n...##.#\n..E.#.#\n#.#....\n..#..##\n.#..#..\n7 4\n.#.S\n##..\n##..\n....\n.#.E\n#.#.\n#.#.\n6 7\n##...#.\n#.###E.\n.....#.\n.#....#\nS#..#.#\n....#..\n',
        output: '#1 4\n#2 3\n#3 3\n#4 4\n#5 -1\n',
      },
    ],
    reference:
      'import sys\nfrom collections import deque\ninput = sys.stdin.readline\n\nT = int(input())\nfor t in range(1, T + 1):\n    n, m = map(int, input().split())\n    grid = [input().strip() for _ in range(n)]\n    for i in range(n):\n        for j in range(m):\n            if grid[i][j] == "S":\n                start = (i, j)\n    dist = [[-1] * m for _ in range(n)]\n    dist[start[0]][start[1]] = 0\n    q = deque([start])\n    answer = -1\n    while q:\n        r, c = q.popleft()\n        if grid[r][c] == "E":\n            answer = dist[r][c]\n            break\n        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n            nr, nc = r + dr, c + dc\n            if 0 <= nr < n and 0 <= nc < m and grid[nr][nc] != "#" and dist[nr][nc] < 0:\n                dist[nr][nc] = dist[r][c] + 1\n                q.append((nr, nc))\n    print(f"#{t} {answer}")\n',
  },
  {
    id: 'task-assign',
    kind: 'backtrack',
    level: 'medium',
    title: '야간 작업 배정',
    statement:
      '엔지니어 N명에게 야간 작업 N개를 하나씩 맡겨요. `cost[i][j]` 는 i번 엔지니어가 j번 작업을 할 때 걸리는 시간이에요.\n모든 작업을 한 명씩 맡겼을 때 걸리는 시간 합의 최솟값을 출력하세요.',
    input: '- 첫 줄에 T\n- 각 케이스: 첫 줄에 N (2 ≤ N ≤ 8), 다음 N줄에 숫자 N개씩 (1 ~ 99)',
    output: '- 각 케이스마다 `#번호 최소합`',
    tip: '순열을 다 만드는 백트래킹이에요. 지금까지 합이 이미 최솟값 이상이면 더 내려가지 않는 "가지치기" 를 하면 빨라요.',
    sample: { input: '2\n3\n4 2 8\n4 3 7\n3 1 6\n2\n5 1\n1 5\n', output: '#1 12\n#2 2\n' },
    hidden: [
      {
        input:
          '5\n4\n47 95 61 4\n81 53 32 81\n99 52 6 49\n5 60 9 8\n4\n25 96 9 78\n44 47 35 43\n79 6 34 96\n92 89 41 36\n4\n1 93 97 77\n82 9 4 30\n14 61 92 60\n50 33 56 64\n3\n64 24 2\n95 39 89\n99 20 78\n3\n42 41 59\n47 77 11\n66 26 51\n',
        output: '#1 68\n#2 95\n#3 98\n#4 117\n#5 79\n',
      },
      {
        input:
          '5\n8\n21 32 53 9 84 5 62 71\n70 42 21 55 14 10 34 80\n11 27 13 54 64 91 58 23\n30 18 54 59 80 87 31 96\n69 86 98 16 38 38 36 73\n35 48 33 95 34 26 57 32\n24 32 31 20 37 75 25 42\n9 51 33 32 65 68 30 84\n8\n13 84 60 5 14 1 61 30\n58 48 6 38 30 16 7 25\n77 75 25 10 48 66 23 58\n78 34 86 1 14 82 77 91\n80 45 28 5 48 44 19 6\n27 33 5 77 94 84 27 2\n42 53 87 48 24 80 40 10\n27 5 64 71 62 9 53 13\n8\n51 85 71 20 82 69 12 84\n21 51 90 35 53 37 86 40\n54 7 40 96 73 46 54 54\n3 99 47 83 26 51 94 52\n27 1 56 21 55 15 12 52\n74 47 59 99 21 17 2 7\n71 19 83 51 12 74 80 48\n95 65 22 19 45 37 21 67\n3\n9 14 50\n63 97 26\n39 17 6\n5\n41 7 78 82 50\n12 92 80 89 21\n82 29 80 52 79\n26 61 24 73 28\n6 52 67 21 50\n',
        output: '#1 132\n#2 90\n#3 113\n#4 52\n#5 110\n',
      },
    ],
    reference:
      'import sys\ninput = sys.stdin.readline\n\ndef solve(cost, n):\n    best = float("inf")\n    used = [False] * n\n    def go(i, total):\n        nonlocal best\n        if total >= best:\n            return  # 가지치기\n        if i == n:\n            best = total\n            return\n        for j in range(n):\n            if not used[j]:\n                used[j] = True\n                go(i + 1, total + cost[i][j])\n                used[j] = False\n    go(0, 0)\n    return best\n\nT = int(input())\nfor t in range(1, T + 1):\n    n = int(input())\n    cost = [list(map(int, input().split())) for _ in range(n)]\n    print(f"#{t} {solve(cost, n)}")\n',
  },
  {
    id: 'outage-wall',
    kind: 'sim',
    level: 'hard',
    title: '장애 전파 막기',
    statement:
      'N×M 서버 격자에서 0 은 정상 서버, 1 은 방화벽, 2 는 장애 서버예요. 장애는 상하좌우의 정상 서버로 계속 번져요.\n번지기 전에 정상 서버 자리 중 **정확히 3곳**에 방화벽을 새로 세울 수 있어요.\n장애가 다 번진 뒤 남는 정상 서버 수의 최댓값을 출력하세요.',
    input:
      '- 첫 줄에 T\n- 각 케이스: 첫 줄에 N M (3 ≤ N, M ≤ 8), 다음 N줄에 0 · 1 · 2 가 M개씩. 정상 서버는 3곳 이상, 장애 서버는 1곳 이상이에요',
    output: '- 각 케이스마다 `#번호 최대정상서버수`',
    tip: '빈칸 3곳 고르기 (itertools.combinations, 많아야 64C3 = 41664가지) × BFS 로 번지기. 격자는 고를 때마다 복사해서 써요.',
    sample: { input: '1\n4 6\n0 0 0 0 0 0\n1 0 0 0 0 2\n1 1 1 0 0 2\n0 0 0 0 0 2\n', output: '#1 9\n' },
    hidden: [
      {
        input:
          '5\n5 3\n0 2 1\n0 1 1\n1 1 0\n0 0 1\n1 1 0\n4 6\n0 0 0 0 0 2\n0 0 0 1 1 1\n0 0 0 0 1 0\n1 0 0 2 0 1\n3 3\n0 0 0\n0 2 0\n0 2 0\n7 5\n0 0 0 0 0\n1 0 0 0 1\n0 1 0 1 2\n0 0 1 1 0\n0 1 1 0 0\n0 0 0 0 0\n0 2 0 0 0\n7 5\n1 1 0 0 1\n0 0 0 0 0\n0 0 0 0 0\n0 0 0 0 0\n1 0 0 1 1\n0 0 0 1 0\n1 2 0 1 1\n',
        output: '#1 3\n#2 12\n#3 2\n#4 16\n#5 21\n',
      },
      {
        input:
          '5\n7 7\n0 2 1 0 2 0 0\n0 0 0 1 0 0 2\n0 0 0 0 1 1 0\n0 0 0 1 1 1 0\n1 1 0 1 0 0 0\n0 0 0 1 1 1 1\n0 0 0 1 0 0 1\n4 3\n1 0 0\n0 1 2\n1 0 1\n0 0 2\n7 6\n0 0 0 0 2 0\n1 1 0 0 0 0\n0 0 1 0 2 1\n0 0 1 0 0 0\n1 1 0 2 0 1\n1 1 1 0 0 0\n0 2 2 1 0 1\n5 6\n0 0 1 0 0 0\n0 0 0 1 0 0\n2 0 1 0 0 0\n0 1 0 1 0 0\n1 0 1 0 0 0\n3 3\n0 0 1\n1 2 0\n2 0 0\n',
        output: '#1 22\n#2 3\n#3 10\n#4 19\n#5 2\n',
      },
    ],
    reference:
      'import sys\nfrom collections import deque\nfrom itertools import combinations\ninput = sys.stdin.readline\n\ndef safe_after(grid, n, m):\n    g = [row[:] for row in grid]\n    q = deque((i, j) for i in range(n) for j in range(m) if g[i][j] == 2)\n    while q:\n        r, c = q.popleft()\n        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n            nr, nc = r + dr, c + dc\n            if 0 <= nr < n and 0 <= nc < m and g[nr][nc] == 0:\n                g[nr][nc] = 2\n                q.append((nr, nc))\n    return sum(row.count(0) for row in g)\n\nT = int(input())\nfor t in range(1, T + 1):\n    n, m = map(int, input().split())\n    grid = [list(map(int, input().split())) for _ in range(n)]\n    empty = [(i, j) for i in range(n) for j in range(m) if grid[i][j] == 0]\n    best = 0\n    for walls in combinations(empty, 3):\n        for r, c in walls:\n            grid[r][c] = 1\n        best = max(best, safe_after(grid, n, m))\n        for r, c in walls:\n            grid[r][c] = 0\n    print(f"#{t} {best}")\n',
  },
  ...swTopics,
]

export const swProblemById = Object.fromEntries(swProblems.map((p) => [p.id, p])) as Record<string, SwProblem>

/** A mock exam: one simulation problem and one search problem, like the real test's two. */
export const swMockPairs: [string, string][] = [
  ['cleaning-robot', 'cable-maze'],
  ['outage-wall', 'task-assign'],
  ['cleaning-robot', 'task-assign'],
  ['outage-wall', 'cable-maze'],
  ['cleaning-robot', 'lowest-latency'],
  ['outage-wall', 'all-connected'],
]
