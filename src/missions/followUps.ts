import { blackMission } from './black/kit'
import type { BlackSpec, KitPlace } from './black/kit'

/**
 * 후속 버그 (G-9f): work done 마도진's way (shipped today, no test) may come back a few days
 * later (missions/fork.ts, game/fork.ts). Each lives in its own folder under ~/followup, in the
 * shape of the black kit (files, a small Git history, declarative checks).
 *
 * All have one story: a later commit quietly undid the fix (nothing guarded it). Find that commit
 * with `git log -S`, `git revert` it on a new branch, and commit the test this time.
 */
const PLACE: KitPlace = { folder: 'followup', service: '맑은 출근길', black: false }

interface Regression {
  id: string
  title: string
  summary: string
  /** The file the fix lives in, as it was fixed and as the later commit left it. */
  file: string
  good: string
  bad: string
  /** Text only the bad version has (what `git log -S` looks for). */
  marker: string
  /** The commit that undid the fix, and an unrelated one after it (so it is `HEAD~1`). */
  culprit: string
  after: { message: string; files: Record<string, string> }
  first: string
  branch: string
  test: { path: string; text: string }
  order: string
  advice: string
  done: [string, string]
}

function regression(r: Regression): BlackSpec {
  return {
    id: r.id,
    title: r.title,
    summary: r.summary,
    rank: 'intern',
    skill: 'Git',
    chapter: 'collab-revert',
    culture: '고친 값에는 테스트를 같이 둔다',
    order: r.order,
    advice: r.advice,
    done: r.done,
    files: { [r.test.path]: r.test.text },
    setup: [
      {
        git: {
          commits: [
            { message: r.first, files: { [r.file]: r.good } },
            { message: r.culprit, files: { [r.file]: r.bad } },
            r.after,
          ],
        },
      },
    ],
    names: [r.branch],
    steps: [
      {
        label: `\`${r.branch}\` 브랜치에서 되돌린 커밋을 찾아 git revert 하기`,
        hint: `\`git switch -c ${r.branch}\` → \`git log -S "${r.marker}" --oneline\` 으로 그 커밋 해시를 보고 → \`git revert <해시>\`. 해시 대신 \`git revert HEAD~1\` (지금보다 한 칸 전) 도 돼요.`,
        check: [
          { gitRef: { ref: r.branch, contains: `Revert "${r.culprit}"` } },
          { git: { ref: r.branch, file: r.file, equals: r.good } },
        ],
        solve: [
          { sh: `git switch -c ${r.branch}` },
          { sh: `git log -S "${r.marker}" --oneline` },
          { sh: 'git revert HEAD~1' },
        ],
        note: '`-S 글자` 는 그 글자가 생기거나 없어진 커밋만 보여 줘요. 범인 커밋은 지우지 않고, 반대로 바꾸는 새 커밋 (revert) 을 쌓아요.',
      },
      {
        label: `테스트 초안 (${r.test.path}) 을 같은 브랜치에 커밋하기`,
        hint: `\`git add ${r.test.path}\` → \`git commit -m "test: 고친 값을 지키는 테스트"\`.`,
        check: [{ git: { ref: r.branch, file: r.test.path, equals: r.test.text } }],
        solve: [{ sh: `git add ${r.test.path}` }, { sh: 'git commit -m "test: 고친 값을 지키는 테스트"' }],
        note: '이제 누가 다시 같은 값을 넣으면 이 테스트가 실패해서 PR 단계에서 걸려요.',
      },
    ],
  }
}

// ── 버스 캐시 (bus-cache-timeout 의 후속) ──

const busAt = (seconds: number) => `package commute;

public class BusService {

    private static final int CACHE_SECONDS = ${seconds};

    private final Cache<String, BusArrival> cache = new Cache<>(CACHE_SECONDS);

    public BusArrival arrival(String stationId) {
        return cache.getOrLoad(stationId, () -> BusApi.fetch(stationId));
    }
}
`

export const busCacheRegression = blackMission(
  regression({
    id: 'bus-cache-regression',
    title: '버스 도착 시간이 또 늦게 바뀌는 문제',
    summary:
      '테스트 없이 고쳤던 버스 캐시가 정리 커밋에 묻혀 30초로 돌아갔다. git log -S 로 그 커밋을 찾아 git revert 로 되돌리고, 이번엔 테스트를 같이 커밋한다.',
    file: 'src/BusService.java',
    good: busAt(10),
    bad: busAt(30),
    marker: 'CACHE_SECONDS = 30',
    first: 'feat: 버스 도착 캐시 10초',
    culprit: 'refactor: 캐시 설정 정리',
    after: {
      message: 'feat: 정류장 이름 표시',
      files: {
        'src/StationName.java': `package commute;

public class StationName {

    public static String of(String stationId) {
        return StationApi.fetch(stationId).name();
    }
}
`,
      },
    },
    branch: 'fix/bus-cache-again',
    test: {
      path: 'test/BusServiceTest.java',
      text: `package commute;

class BusServiceTest {
    @Test void cacheIsTenSeconds() { assertEquals(10, BusService.cacheSeconds()); }
}
`,
    },
    order:
      '지난번 버스 캐시 건, 또 30초로 돌아갔대. 민원 또 들어왔어. 누가 언제 바꿨는지 찾아서 오늘 안에 되돌려. 브랜치는 `fix/bus-cache-again`.',
    advice:
      '그때 테스트가 있었으면 누가 숫자를 바꿨을 때 바로 빨간불이 켜졌을 거예요. `git log -S "CACHE_SECONDS = 30" --oneline` 으로 그 숫자를 넣은 커밋을 찾고, `git revert` 로 되돌려요. 테스트 초안 (`test/BusServiceTest.java`) 은 폴더에 넣어 뒀어요. 이번엔 같이 커밋해요.',
    done: [
      '되돌렸으면 됐어. 테스트도 넣었다며? …그래, 이번엔 안 돌아가겠지.',
      '이제 누가 숫자를 바꾸면 테스트가 먼저 알려 줘요. 테스트는 다음 사람을 위한 메모이기도 해요.',
    ],
  }),
  PLACE,
)

// ── 날씨 API 주소 (revert-test-server 의 후속) ──

const weatherAt = (url: string) => `package commute;

public final class ApiConfig {
    public static final String WEATHER_BASE = "${url}";
    public static final int TIMEOUT_MS = 3000;
}
`

export const weatherTestServerAgain = blackMission(
  regression({
    id: 'weather-test-server-again',
    title: '날씨가 또 안 나오는 문제',
    summary:
      '되돌렸던 테스트 서버 주소가 다른 커밋에 섞여 다시 들어갔다. git log -S 로 그 커밋을 찾아 git revert 로 되돌리고, 이번엔 운영 주소를 확인하는 테스트를 같이 커밋한다.',
    file: 'src/ApiConfig.java',
    good: weatherAt('https://apis.data.go.kr'),
    bad: weatherAt('http://localhost:8080/mock'),
    marker: 'localhost:8080/mock',
    first: 'feat: 날씨 API 설정 분리, 타임아웃 3초',
    culprit: 'chore: 로컬 개발 설정 맞추기',
    after: {
      message: 'docs: 날씨 API 설명',
      files: { 'docs/weather.md': '# 날씨 API\n\n운영 주소는 공공데이터포털 (apis.data.go.kr) 이에요.\n' },
    },
    branch: 'fix/weather-again',
    test: {
      path: 'test/ApiConfigTest.java',
      text: `package commute;

class ApiConfigTest {
    @Test void weatherUsesRealServer() { assertTrue(ApiConfig.WEATHER_BASE.startsWith("https://apis.data.go.kr")); }
}
`,
    },
    order:
      '날씨 또 안 나와. 지난번에 뺀 테스트 서버 주소가 또 들어갔대. 같은 걸 두 번 고치게 하지 마. 브랜치는 `fix/weather-again`.',
    advice:
      '주소를 지켜 주는 테스트가 없어서, 누가 자기 PC 설정을 맞추다 또 커밋했나 봐요. `git log -S "localhost:8080/mock" --oneline` 으로 찾고 `git revert` 해요. 테스트 초안 (`test/ApiConfigTest.java`) 도 같이 커밋해요.',
    done: [
      '됐네. 이번엔 테스트가 지킨다며? 세 번째는 없다.',
      '테스트가 있으면 같은 실수가 PR 에서 먼저 걸려요. 고친 건 테스트로 남겨 두는 게 제일 오래가요.',
    ],
  }),
  PLACE,
)

/** Every follow-up mission (all are in missions/index.ts too). */
export const followUps = [busCacheRegression, weatherTestServerAgain]
