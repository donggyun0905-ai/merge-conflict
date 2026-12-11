/**
 * Python versions of the contest problems: the starting code and a correct answer for each.
 * The statement, samples and hidden cases are shared with the JavaScript version (data/contest.ts).
 * Python is one of the languages the Samsung SW 역량테스트 takes (C · C++ · Java · Python); JavaScript is not.
 */

export interface PyVersion {
  template: string
  reference: string
}

export const contestPy: Record<string, PyVersion> = {
  'bad-air-days': {
    template: `def solution(values):
    # 81 이상인 값의 개수
    return 0
`,
    reference: `def solution(values):
    return sum(1 for v in values if v >= 81)
`,
  },
  'next-bus': {
    template: `def solution(minutes):
    return -1
`,
    reference: `def solution(minutes):
    ok = [m for m in minutes if m > 0]
    return min(ok) if ok else -1
`,
  },
  'commit-convention': {
    template: `def solution(messages):
    return 0
`,
    reference: `import re

def solution(messages):
    return sum(1 for m in messages if re.match(r"^(feat|fix|docs|chore): .", m))
`,
  },
  'total-lag': {
    template: `def solution(parts):
    return 0
`,
    reference: `def solution(parts):
    return sum(max(0, end - committed) for committed, end in parts)
`,
  },
  'worst-station': {
    template: `def solution(reports):
    return ''
`,
    reference: `def solution(reports):
    total = {}
    for station, v in reports:
        t, n = total.get(station, (0, 0))
        total[station] = (t + v, n + 1)
    best, best_avg = '', float('-inf')
    for station in sorted(total):
        t, n = total[station]
        if t / n > best_avg:
            best, best_avg = station, t / n
    return best
`,
  },
  'dedupe-signups': {
    template: `def solution(ids):
    return []
`,
    reference: `def solution(ids):
    return list(dict.fromkeys(ids))
`,
  },
  'busiest-hour': {
    template: `def solution(times):
    return 0
`,
    reference: `def solution(times):
    n = [0] * 24
    for t in times:
        n[int(t[:2])] += 1
    return n.index(max(n))
`,
  },
  'count-sessions': {
    template: `def solution(events, gap):
    return 0
`,
    reference: `from collections import defaultdict

def solution(events, gap):
    by_user = defaultdict(list)
    for user, minute in events:
        by_user[user].append(minute)
    sessions = 0
    for minutes in by_user.values():
        minutes.sort()
        sessions += 1
        for a, b in zip(minutes, minutes[1:]):
            if b - a > gap:
                sessions += 1
    return sessions
`,
  },
  'merge-bookings': {
    template: `def solution(bookings):
    return []
`,
    reference: `def solution(bookings):
    out = []
    for a, b in sorted(bookings):
        if out and a <= out[-1][1]:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out
`,
  },
  'deploy-order': {
    template: `def solution(services, deps):
    return []
`,
    reference: `import heapq

def solution(services, deps):
    indeg = {s: 0 for s in services}
    nxt = {s: [] for s in services}
    for a, b in deps:
        nxt[a].append(b)
        indeg[b] += 1
    ready = [s for s in services if indeg[s] == 0]
    heapq.heapify(ready)
    out = []
    while ready:
        s = heapq.heappop(ready)
        out.append(s)
        for t in nxt[s]:
            indeg[t] -= 1
            if indeg[t] == 0:
                heapq.heappush(ready, t)
    return out if len(out) == len(services) else []
`,
  },
  'fewest-stops': {
    template: `def solution(links, start, end):
    return -1
`,
    reference: `from collections import deque

def solution(links, start, end):
    if start == end:
        return 0
    g = {}
    for a, b in links:
        g.setdefault(a, []).append(b)
        g.setdefault(b, []).append(a)
    dist = {start: 0}
    q = deque([start])
    while q:
        s = q.popleft()
        for t in g.get(s, []):
            if t in dist:
                continue
            dist[t] = dist[s] + 1
            if t == end:
                return dist[t]
            q.append(t)
    return -1
`,
  },
  'ttl-dedupe': {
    template: `def solution(events, ttl):
    return 0
`,
    reference: `def solution(events, ttl):
    accepted_at = {}
    kept = 0
    for event_id, second in events:
        at = accepted_at.get(event_id)
        if at is not None and second - at < ttl:
            continue
        accepted_at[event_id] = second
        kept += 1
    return kept
`,
  },
}
