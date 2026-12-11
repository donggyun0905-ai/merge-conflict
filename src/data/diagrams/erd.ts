import { box, edge, rows } from './helpers'
import type { DiagramDef } from './types'

/** ERD 기초: tables as boxes of columns, a 1:N line, many-to-many split by a junction table. */
const erdBasics: DiagramDef = {
  id: 'erd-basics',
  title: 'ERD: 표 · 키 · 관계 · 다대다',
  width: 640,
  height: 330,
  nodes: [
    box('ch', 16, 16, 170, 'customers', { h: 28, tone: 'dark' }),
    ...rows('c', 16, 48, 170, ['PK id', 'email (unique)', 'name']),
    box('oh', 236, 16, 170, 'orders', { h: 28, tone: 'dark' }),
    ...rows('o', 236, 48, 170, ['PK id', 'customer_id', 'ordered_at']),
    box('ph', 456, 16, 170, 'products', { h: 28, tone: 'dark' }),
    ...rows('p', 456, 48, 170, ['id', 'name', 'price']),
  ],
  steps: [
    { say: 'ERD 는 표를 상자로, 열을 줄로 그린 **설계도**예요. 기획서의 명사가 표가 돼요.' },
    {
      say: 'products 의 id 는 **PK** 가 아니에요. 같은 id 가 두 번 들어가도 못 막아요.',
      glow: ['ph'],
      tone: [{ id: 'ph', tone: 'warn' }],
    },
    {
      cmd: 'id integer [pk, increment]',
      say: 'PK 를 붙였어요. 보통 숫자 id 를 자동 증가로 둬요.',
      remove: ['p1', 'p2', 'p3'],
      add: rows('q', 456, 48, 170, ['PK id', 'name', 'price']),
      tone: [{ id: 'ph', tone: 'dark' }],
      glow: ['q1'],
    },
    {
      cmd: 'Ref: orders.customer_id > customers.id',
      say: '고객 1 : 주문 N. **FK 는 N 쪽**이 가져요 (orders.customer_id).',
      add: [edge('e-oc', 'o2', 'c1', { label: 'N : 1' })],
      relabel: [{ id: 'o2', label: 'FK customer_id' }],
      glow: ['o2', 'c1'],
    },
    {
      cmd: 'Ref: orders.id <> products.id',
      say: '주문 ↔ 상품은 **다대다**. 어느 쪽에 FK 를 둬도 한 칸에 여러 값이 들어가요.',
      add: [edge('e-op', 'o1', 'q1', { label: 'N : M', dashed: true })],
      glow: ['e-op'],
    },
    {
      say: '가운데 **중간 표** order_items 를 두면 1:N 두 개로 풀려요.',
      remove: ['e-op'],
      add: [
        box('ih', 346, 186, 190, 'order_items', { h: 28, tone: 'sky' }),
        ...rows('i', 346, 218, 190, ['PK,FK order_id', 'PK,FK product_id', 'qty']),
        edge('e-io', 'i1', 'o1', { label: 'N : 1' }),
        edge('e-ip', 'i2', 'q1', { label: 'N : 1' }),
      ],
      glow: ['ih', 'i1', 'i2'],
    },
    {
      cmd: 'erd apply shop.dbml',
      say: '두 FK 를 합친 것이 PK (**복합 키**). 검사가 깨끗하면 ERD 로 표를 만들어요.',
      glow: ['ch', 'oh', 'ph', 'ih'],
    },
  ],
}

export const erdDiagrams: DiagramDef[] = [erdBasics]
