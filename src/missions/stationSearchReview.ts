import { prFor, readPrs } from '../pr/engine'
import { HOME, REPO_DIR } from '../terminal/fs'
import { COWORKER, branchExists, commitToBranch, seedCommuteApp } from '../terminal/seed'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { fileAt, workBranch } from './helpers'
import type { MissionDef } from './types'

/**
 * 주니어 · 코드 리뷰 받기 (docs/GAPS_PLAN.md G-8b): 박지훈 hands over a half-done branch for the
 * app's station search before his leave. Push it, open the PR, and take the three comments every
 * junior hears sooner or later: SQL glued together from user input (강보라, injection), names that
 * say nothing (`tmp` · `data2`), and a new public method with no test (박지훈). Fix them on the same
 * branch until both reviewers approve. Judged by the PR (pr/engine.ts) and the branch's files.
 */

export const BRANCH = 'feat/station-search'
export const REPO_FILE = 'src/StationRepository.java'
export const TEST_FILE = 'test/StationRepositoryTest.java'

export const STARTER = `package app.commute;

import java.sql.*;
import java.util.ArrayList;
import java.util.List;

/** 정류장 표 (stations) 를 읽어요. */
public class StationRepository {
    private final Connection conn;

    public StationRepository(Connection conn) {
        this.conn = conn;
    }

    /** 정류장 이름으로 찾기 (앱 검색창). */
    public List<String> searchByName(String tmp) throws SQLException {
        List<String> data2 = new ArrayList<>();
        Statement st = conn.createStatement();
        ResultSet rs = st.executeQuery("SELECT name FROM stations WHERE name LIKE '%" + tmp + "%'");
        while (rs.next()) {
            data2.add(rs.getString("name"));
        }
        return data2;
    }
}
`

async function prepare(disk: Disk) {
  await disk.mkdirp(HOME)
  if (!(await disk.exists(`${REPO_DIR}/.git`))) await seedCommuteApp(disk)
  if (await branchExists(disk, BRANCH)) return
  await commitToBranch(disk, {
    branch: BRANCH,
    files: { [REPO_FILE]: STARTER },
    message: 'feat: DTV-118 정류장 이름 검색 (작업 중)',
    author: COWORKER,
    isoDate: '2026-03-20T18:40:00+09:00',
  })
}

async function myPr(ws: Workspace) {
  return prFor(await readPrs(ws.disk), REPO_DIR, BRANCH) ?? null
}

/** The branch as pushed (what the reviewers see): the last push of it. */
async function pushed(ws: Workspace, path: string): Promise<string | null> {
  const p = [...ws.pushes].reverse().find((x) => x.branch === BRANCH)
  return p ? fileAt(ws, p.oid, path) : null
}

export const safeSql = (src: string | null) =>
  !!src &&
  /prepareStatement\s*\(/.test(src) &&
  /\.setString\s*\(\s*1\s*,/.test(src) &&
  !/"[^"]*\b(SELECT|WHERE)\b[^"]*"\s*\+/i.test(src)
export const goodNames = (src: string | null) => !!src && !/\b(tmp|data2)\b/.test(src)
export const hasTest = (src: string | null) => !!src && /@Test\b/.test(src) && /searchByName\s*\(/.test(src)

export const stationSearchReview: MissionDef = {
  id: 'station-search-review',
  title: '정류장 검색 PR 리뷰 받기',
  summary:
    '박지훈 대리가 휴가 전에 넘긴 브랜치 feat/station-search 를 push 해 PR 을 만들고, 리뷰 세 가지 (SQL 인젝션 · 이름 · 테스트 없음) 를 같은 브랜치에서 고쳐 승인받는다.',
  rank: '주니어',
  skill: 'Git · 코드 리뷰',
  service: '맑은 출근길',
  from: 'angel',
  chapter: 'code-review',
  names: [BRANCH, REPO_FILE, TEST_FILE],
  parSeconds: 600,
  parCommands: 14,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'switch',
      label: `받은 브랜치로 옮기기 (git switch ${BRANCH})`,
      hint: `\`cd ~/commute-app\` → \`git switch ${BRANCH}\` → \`git log --oneline -3\` 로 박지훈의 커밋 확인.`,
      gui: `**소스 제어** 앱 브랜치 목록에서 \`${BRANCH}\` 로 바꾸기.`,
      check: async (ws) => (await workBranch(ws)) === BRANCH || !!(await myPr(ws)),
    },
    {
      id: 'pr',
      label: 'push 하고 PR 만들기',
      hint: `\`git push origin ${BRANCH}\` → \`gh pr create --title "feat: 정류장 이름 검색" --body "앱 검색창에서 쓰는 이름 검색"\` → \`gh pr view --comments\`.`,
      gui: '소스 제어 앱에서 push → `PR` 탭의 만들기 폼.',
      check: async (ws) => !!(await myPr(ws)),
    },
    {
      id: 'sql',
      label: '강보라: SQL 을 이어 붙이지 말고 ? 와 PreparedStatement 로',
      hint: '`src/StationRepository.java` 에서 `conn.prepareStatement("SELECT name FROM stations WHERE name LIKE ?")` 다음 `ps.setString(1, "%" + keyword + "%")`, `ps.executeQuery()`. 고쳐서 커밋하고 같은 브랜치에 push.',
      gui: '코드 앱에서 `src/StationRepository.java` 를 고쳐 저장 → 소스 제어 앱에서 커밋 · push.',
      check: async (ws) => safeSql(await pushed(ws, REPO_FILE)),
      async stuck(ws) {
        const local = await ws.disk.readText(`${REPO_DIR}/${REPO_FILE}`).catch(() => null)
        if (safeSql(local) && !safeSql(await pushed(ws, REPO_FILE)))
          return '고친 건 아직 PR 에 없어요. 커밋하고 `git push origin feat/station-search` 하면 다시 리뷰해요.'
        if (local && /prepareStatement/.test(local) && !/setString\s*\(\s*1/.test(local))
          return '`?` 자리에 값을 넣어야 해요: `ps.setString(1, "%" + keyword + "%")` (자리 번호는 1부터).'
        return null
      },
    },
    {
      id: 'names',
      label: '박지훈: tmp · data2 대신 담긴 것을 이름으로',
      hint: '`tmp` → `keyword`, `data2` → `names` (쓰는 곳 모두). 같은 커밋에 넣어도 돼요.',
      gui: '코드 앱에서 이름을 바꿔 저장 → 커밋 · push.',
      check: async (ws) => goodNames(await pushed(ws, REPO_FILE)),
    },
    {
      id: 'test',
      label: '박지훈: test/StationRepositoryTest.java 에 searchByName 테스트',
      hint: '`mkdir -p test` 다음 `code test/StationRepositoryTest.java` 에 `@Test` 가 붙은 메서드 하나 (searchByName 을 부르고 결과를 assertEquals). `git add test` 를 잊지 말아요 (새 파일은 `-a` 로 안 들어가요).',
      gui: '코드 앱 위 칸에 `~/commute-app/test/StationRepositoryTest.java` 를 쓰고 엔터 → `폴더 만들고 열기` → 써서 저장 → 소스 제어 앱에서 그 파일을 스테이지 → 커밋 · push.',
      check: async (ws) => hasTest(await pushed(ws, TEST_FILE)),
      async stuck(ws) {
        const local = await ws.disk.readText(`${REPO_DIR}/${TEST_FILE}`).catch(() => null)
        if (hasTest(local) && !hasTest(await fileAt(ws, BRANCH, TEST_FILE)))
          return '테스트 파일이 커밋에 없어요. 새 파일은 `git commit -a` 로 안 들어가요: `git add test/StationRepositoryTest.java` 먼저.'
        return null
      },
    },
    {
      id: 'approved',
      label: '두 사람 모두 승인 (gh pr view)',
      hint: '`gh pr view` 에 강보라 · 박지훈 모두 승인이면 끝이에요. 남은 코멘트는 `gh pr view --comments`.',
      gui: '소스 제어 앱 `PR` 탭에서 리뷰 상태 보기.',
      check: async (ws) => (await myPr(ws))?.state === 'approved',
    },
  ],

  solution: [
    {
      title: '받은 브랜치',
      commands: ['cd ~/commute-app', `git switch ${BRANCH}`, 'git log --oneline -2', `cat ${REPO_FILE}`],
      text: '작업 중이던 커밋 하나. 검색은 되지만 리뷰에서 걸릴 곳이 세 군데 있어요.',
    },
    {
      title: 'PR 만들기',
      commands: [
        `git push origin ${BRANCH}`,
        'gh pr create --title "feat: 정류장 이름 검색" --body "앱 검색창에서 쓰는 정류장 이름 검색 (DTV-118)"',
        'gh pr view --comments',
      ],
      text: '리뷰는 사람을 평가하는 게 아니라 코드를 같이 보는 거예요. 코멘트 하나하나가 할 일 목록이에요.',
    },
    {
      title: 'SQL · 이름 고치기',
      commands: [
        "sed -i 's/String tmp/String keyword/' src/StationRepository.java",
        "sed -i 's/data2/names/g' src/StationRepository.java",
        'sed -i \'s/Statement st = conn.createStatement();/PreparedStatement ps = conn.prepareStatement("SELECT name FROM stations WHERE name LIKE ?");/\' src/StationRepository.java',
        'sed -i \'s/ResultSet rs = st.executeQuery(.*);/ps.setString(1, "%" + keyword + "%");\\n        ResultSet rs = ps.executeQuery();/\' src/StationRepository.java',
        'cat src/StationRepository.java',
      ],
      text: '값은 SQL 글자에 붙이지 않고 `?` 자리에 따로 넣어요. 드라이버가 값으로만 다뤄서 쿼리 모양이 바뀌지 않아요.',
    },
    {
      title: '테스트 넣기',
      commands: [
        'mkdir -p test',
        "echo 'class StationRepositoryTest {' > test/StationRepositoryTest.java",
        'echo \'    @Test void searchByName_finds() throws Exception { assertEquals(List.of("수원역"), repo.searchByName("수원")); }\' >> test/StationRepositoryTest.java',
        'echo \'    @Test void searchByName_quote() throws Exception { assertEquals(List.of(), repo.searchByName("x%27 OR %271%27=%271")); }\' >> test/StationRepositoryTest.java',
        "echo '}' >> test/StationRepositoryTest.java",
        'git add test/StationRepositoryTest.java',
      ],
      text: '찾는 경우 하나, 따옴표가 섞인 이상한 입력 하나. 두 번째가 인젝션을 막았는지 지켜 줘요.',
    },
    {
      title: '같은 브랜치에 push',
      commands: [
        'git commit -am "fix: DTV-118 검색 SQL 을 PreparedStatement 로, 이름 정리, 테스트 추가"',
        `git push origin ${BRANCH}`,
        'gh pr view',
      ],
      text: '새 PR 을 만들지 않아요. 같은 브랜치에 push 하면 PR 이 따라가고, 고친 코멘트는 해결, 두 사람이 승인해요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '박지훈 대리가 내일부터 휴가라 정류장 검색 브랜치를 넘겨줬어요. PR 올리고 리뷰 받아서 승인까지 부탁해요!',
      },
    ],
    steps: {
      pr: [
        {
          from: 'angel',
          text: '리뷰가 왔어요. 강보라 선임이 보안, 박지훈 대리가 이름이랑 테스트. 세 개 다 같은 브랜치에서 고치면 돼요.',
        },
      ],
      sql: [{ from: 'angel', text: '인젝션은 신입 때 꼭 한 번 듣는 코멘트예요. 이제 평생 안 잊을 거예요.' }],
    },
    complete: [
      { from: 'angel', text: '승인 둘! 리뷰를 할 일 목록처럼 하나씩 지운 거, 정말 좋았어요.' },
      { from: 'devil', text: '검색창은 아무나 쓰는 곳이야. 입력은 늘 의심해.' },
    ],
  },
}
