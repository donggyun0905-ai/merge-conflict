import { describe, expect, it } from 'vitest'
import { incidents } from '../data/incidents'
import { ranks } from '../data/ranks'
import { appMeta } from '../os/windows'

const at = (r: string) => ranks.findIndex((x) => x.id === r)

describe('긴급 카드의 앱 버튼', () => {
  it('긴급마다 고치는 앱을 열고, 그 앱은 그 직급 PC 에 있다', () => {
    for (const inc of incidents) {
      const app = appMeta[inc.app]
      expect(app, inc.id).toBeTruthy()
      expect(at(app.minRank ?? 'intern'), `${inc.id} → ${inc.app}`).toBeLessThanOrEqual(at(inc.minRank ?? 'intern'))
    }
  })

  it('SQL 이 아닌 긴급은 DB 클라이언트를 열지 않는다', () => {
    const byId = Object.fromEntries(incidents.map((i) => [i.id, i.app]))
    expect(byId['public-bucket']).toBe('console')
    expect(byId['k8s-oom']).toBe('kube')
    expect(byId['datanode-down']).toBe('hdfs')
    expect(byId['db-delete']).toBe('sql')
  })
})
