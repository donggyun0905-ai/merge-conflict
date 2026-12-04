export type RankId = 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'cto'

export interface Rank {
  id: RankId
  name: string
}

/** Career ladder, lowest first. */
export const ranks: Rank[] = [
  { id: 'intern', name: '인턴' },
  { id: 'junior', name: '주니어' },
  { id: 'mid', name: '미들' },
  { id: 'senior', name: '시니어' },
  { id: 'lead', name: '리드' },
  { id: 'cto', name: 'CTO' },
]

export const rankById = Object.fromEntries(ranks.map((r) => [r.id, r])) as Record<RankId, Rank>
