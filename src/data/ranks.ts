export type RankId = 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'cto'

export interface Rank {
  id: RankId
  name: string
  /** Starting annual salary at this rank (won). */
  salary: number
}

/** Career ladder, lowest first. */
export const ranks: Rank[] = [
  { id: 'intern', name: '인턴', salary: 26_400_000 },
  { id: 'junior', name: '주니어', salary: 38_000_000 },
  { id: 'mid', name: '미들', salary: 50_000_000 },
  { id: 'senior', name: '시니어', salary: 65_000_000 },
  { id: 'lead', name: '리드', salary: 85_000_000 },
  { id: 'cto', name: 'CTO', salary: 120_000_000 },
]

export const rankById = Object.fromEntries(ranks.map((r) => [r.id, r])) as Record<RankId, Rank>
