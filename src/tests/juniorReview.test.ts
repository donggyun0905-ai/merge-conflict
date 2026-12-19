import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { readPrs } from '../pr/engine'
import { BRANCH, stationSearchReview } from '../missions/stationSearchReview'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await stationSearchReview.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

describe('주니어 리뷰 받기 (G-8b)', () => {
  it('CI 교육 바로 다음 주니어 순번', () => {
    const j = rankTrack.junior!
    expect(j.indexOf('station-search-review')).toBe(j.indexOf('edu-ci-basics') + 1)
  })

  it('PR 을 만들면 인젝션 · 이름 · 테스트 세 코멘트, 두 사람이 변경 요청', async () => {
    const t = await ready()
    await t.run(`cd ~/commute-app && git switch ${BRANCH} && git push origin ${BRANCH}`)
    await t.run('gh pr create --title "feat: 정류장 이름 검색" --body "검색"')
    const [pr] = await readPrs(t.ws.disk)
    const rules = pr!.reviews.flatMap((r) => r.comments.map((c) => c.rule)).sort()
    expect(rules).toEqual(['missing-test', 'sql-injection', 'vague-name', 'vague-name'])
    expect(
      pr!.reviews
        .filter((r) => r.state === 'changes')
        .map((r) => r.from)
        .sort(),
    ).toEqual(['강보라', '박지훈'])
    expect(await t.run('gh pr view --comments')).toContain('PreparedStatement')
  })

  it('SQL 만 고치면 강보라는 승인, 박지훈은 아직 변경 요청', async () => {
    const t = await ready()
    await t.run(`cd ~/commute-app && git switch ${BRANCH} && git push origin ${BRANCH}`)
    await t.run('gh pr create --title "feat: 정류장 이름 검색" --body "검색"')
    await t.run(
      'sed -i \'s/Statement st = conn.createStatement();/PreparedStatement ps = conn.prepareStatement("SELECT name FROM stations WHERE name LIKE ?");/\' src/StationRepository.java',
    )
    await t.run(
      'sed -i \'s/ResultSet rs = st.executeQuery(.*);/ps.setString(1, "%" + tmp + "%"); ResultSet rs = ps.executeQuery();/\' src/StationRepository.java',
    )
    await t.run(`git commit -am "fix: DTV-118 SQL" && git push origin ${BRANCH}`)
    const [pr] = await readPrs(t.ws.disk)
    const latest = (from: string) => pr!.reviews.filter((r) => r.from === from).at(-1)!.state
    expect(latest('강보라')).toBe('approved')
    expect(latest('박지훈')).toBe('changes')
    expect(pr!.state).toBe('open')
  })
})
