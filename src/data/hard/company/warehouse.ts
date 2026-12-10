import { rand } from '../../bank/kit'
import type { BankCheck } from '../../bank/types'
import type { HardMission } from '../types'

/**
 * 창고지기 물류 (8-11): a warehouse stock tracker in plain Java + JDBC. Its README: lots with
 * expiry dates picked first-expiry-first-out (FEFO), DAOs that take the connection so one
 * transaction can cover a whole move, and rollback when anything in the middle fails.
 */

// ── 로트: expired lots, the picking order, stock below zero ──

const r = rand(2207)
const ITEMS = ['MILK-1L', 'EGG-30', 'TOFU-300']
const TODAY = '2026-05-01'
interface Lot {
  id: number
  item: string
  qty: number
  received: string
  expires: string
}
const day = (n: number) => `2026-${n <= 30 ? '04' : '05'}-${String(n <= 30 ? n : n - 30).padStart(2, '0')}`
const lots: Lot[] = []
for (let i = 0; i < 15; i++) {
  const recv = 1 + r.int(0, 25)
  lots.push({
    id: 101 + i,
    item: ITEMS[i % 3]!,
    qty: 5 + r.int(0, 40),
    received: day(recv),
    expires: day(recv + 3 + r.int(0, 25)),
  })
}
// Two lots went out twice in the same minute (the move ran twice without a transaction).
lots[4]!.qty = -6
lots[10]!.qty = -3
const expired = lots.filter((l) => l.expires < TODAY)
if (expired.length < 2) throw new Error('창고 로트: 지난 로트가 너무 적어요')
const EXPIRED_IDS = expired.map((l) => l.id).join(',')

const LOT_SQL = `CREATE TABLE hard_lots (lot_id INTEGER PRIMARY KEY, item_code TEXT NOT NULL, qty INTEGER NOT NULL, received_at DATE NOT NULL, expires_at DATE NOT NULL);
INSERT INTO hard_lots VALUES ${lots.map((l) => `(${l.id}, '${l.item}', ${l.qty}, '${l.received}', '${l.expires}')`).join(', ')};`

const PICK = `SELECT item_code, row_number() OVER (PARTITION BY item_code ORDER BY expires_at, received_at, lot_id) AS pick_no, lot_id, qty
  FROM hard_lots WHERE status = 'ok' AND qty > 0`

export const warehouseFefo: HardMission = {
  id: 'co-wms-fefo',
  company: 'warehouse',
  title: '유통기한 지난 우유가 먼저 나갔다',
  rank: 'intern',
  stack: 'sql',
  minMastery: 0,
  from: 'sungho',
  brief: `에휴… 창고지기 물류 출고 목록에 유통기한 지난 로트가 섞였고, 재고가 음수인 로트도 있어요. 오늘은 ${TODAY} 예요. 로트 표는 hard_lots 예요. 지난 로트를 표시하고, 음수 재고를 막고, 유통기한이 빠른 것부터 나가는 출고 순서 뷰를 만들어 주세요.`,
  setup: [{ sql: LOT_SQL }],
  steps: [
    {
      label: `hard_lots 에 status 열 (기본 'ok'), 유통기한이 오늘(${TODAY})보다 앞인 로트는 'expired'`,
      tip: `열은 \`ALTER TABLE hard_lots ADD COLUMN …\` 로 더해요. \`NOT NULL DEFAULT 'ok'\` 를 붙이면 있던 줄도 모두 'ok' 로 채워져요. 그다음 \`UPDATE\` 로 \`expires_at < '${TODAY}'\` 인 로트만 'expired' 로 바꿔요.`,
      check: [
        {
          sql: "SELECT string_agg(lot_id::text, ',' ORDER BY lot_id) FROM hard_lots WHERE status = 'expired'",
          rows: [[EXPIRED_IDS]],
        },
        { sql: "SELECT count(*) FROM hard_lots WHERE status = 'ok'", rows: [[String(lots.length - expired.length)]] },
      ],
      solve: [
        { sql: "ALTER TABLE hard_lots ADD COLUMN status TEXT NOT NULL DEFAULT 'ok'" },
        { sql: `UPDATE hard_lots SET status = 'expired' WHERE expires_at < '${TODAY}'` },
      ],
    },
    {
      label: '음수 재고는 0 으로 고치고, 다시는 음수가 못 들어가게 CHECK (qty >= 0)',
      tip: '순서가 중요해요. 음수 줄이 남아 있으면 제약을 거는 순간 거절돼요. 먼저 `UPDATE … SET qty = 0 WHERE qty < 0`, 그다음 `ALTER TABLE hard_lots ADD CHECK (qty >= 0)`.',
      check: [
        { sql: 'SELECT count(*) FROM hard_lots WHERE qty < 0', rows: [['0']] },
        {
          sql: "SELECT count(*) FROM pg_constraint WHERE conrelid = 'hard_lots'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%qty >= 0%'",
          rows: [['1']],
        },
      ],
      solve: [
        { sql: 'UPDATE hard_lots SET qty = 0 WHERE qty < 0' },
        { sql: 'ALTER TABLE hard_lots ADD CHECK (qty >= 0)' },
      ],
    },
    {
      label:
        "출고 순서 뷰 hard_pick_order(item_code, pick_no, lot_id, qty): status 'ok' 이고 재고가 있는 로트만, 품목마다 유통기한 → 입고일 → lot_id 순으로 1, 2, 3…",
      tip: "품목이 바뀔 때마다 번호를 1 부터 다시 세는 건 창 함수예요: `row_number() OVER (PARTITION BY item_code ORDER BY expires_at, received_at, lot_id) AS pick_no`. PARTITION BY 가 품목별로 나누고, ORDER BY 가 그 안의 순서예요. 'ok' · 재고 조건은 WHERE 에 두면 번호를 매기기 전에 걸러져요. 뷰는 `CREATE VIEW hard_pick_order AS SELECT item_code, …, lot_id, qty FROM hard_lots WHERE …`.",
      check: [
        {
          sqlSame: {
            sql: 'SELECT item_code, pick_no, lot_id, qty FROM hard_pick_order ORDER BY item_code, pick_no',
            expected: `${PICK} ORDER BY item_code, pick_no`,
          },
        },
      ],
      solve: [{ sql: `CREATE VIEW hard_pick_order AS ${PICK}` }],
    },
  ],
  prize: 1_000_000,
  mastery: 7,
  badge: '선입선출 감독',
  done: '먼저 들어온 것보다 먼저 상하는 게 먼저 나가야 해요. 창고에서는 그게 FEFO 예요.',
}

// ── 이동: a stock move without a transaction ──

const SERVICE_BUG = `    public void transfer(int lotId, int fromZone, int toZone, int qty) throws SQLException {
        try (Connection conn = DBConnection.get()) {
            conn.setAutoCommit(true);
            try {
                lotDao.decrease(conn, lotId, fromZone, qty);
                lotDao.increase(conn, lotId, toZone, qty);
                historyDao.insert(conn, lotId, fromZone, toZone, qty);
                conn.commit();
            } catch (SQLException e) {
                throw e;
            }
        }
    }`
const SERVICE_FIX = `    public void transfer(int lotId, int fromZone, int toZone, int qty) throws SQLException {
        try (Connection conn = DBConnection.get()) {
            conn.setAutoCommit(false);
            try {
                lotDao.decrease(conn, lotId, fromZone, qty);
                lotDao.increase(conn, lotId, toZone, qty);
                historyDao.insert(conn, lotId, fromZone, toZone, qty);
                conn.commit();
            } catch (SQLException e) {
                conn.rollback();
                throw e;
            }
        }
    }`
const wrap = (body: string) => `package com.warehouse.service;

import java.sql.Connection;
import java.sql.SQLException;

/** 구역 사이 재고 이동: 빼기 · 넣기 · 이력이 한 트랜잭션이어야 해요. */
public class TransferService {
${body}
}
`
const PATH = 'src/TransferService.java'
const BRANCH = 'fix/transfer-tx'
const TAG = 'v1.4.1'
const BUGGY = wrap(SERVICE_BUG)
const FIXED = wrap(SERVICE_FIX)
const NOTE = '# 변경 기록\n\n- 1.4.0 구역 이동 화면\n'
const NOTE_FIXED = NOTE + '- 1.4.1 재고 이동을 한 트랜잭션으로 (중간 실패 시 롤백)\n'

const onRef = (ref: string): BankCheck[] => [{ git: { ref, file: PATH, equals: FIXED } }]

export const warehouseTransfer: HardMission = {
  id: 'co-wms-transfer',
  company: 'warehouse',
  title: '재고 이동이 반만 됐다',
  rank: 'intern',
  stack: 'git',
  minMastery: 0,
  from: 'yuna',
  brief: `창고지기 물류에서 재고 이동 중 오류가 나면 빼기만 되고 넣기는 안 된 채로 남아요. ${PATH} 가 트랜잭션을 안 써요. 자동 커밋을 끄고, 실패하면 롤백하게 고쳐서 ${BRANCH} 브랜치로 올리고, main 에 머지한 뒤 변경 기록과 태그 ${TAG} 까지 부탁해요.`,
  files: { [PATH]: BUGGY, 'CHANGELOG.md': NOTE },
  setup: [
    { git: { commits: [{ message: 'feat: 구역 사이 재고 이동', files: { [PATH]: BUGGY, 'CHANGELOG.md': NOTE } }] } },
  ],
  steps: [
    {
      label: `${PATH}: setAutoCommit(false), catch 에서 conn.rollback() 하고 ${BRANCH} 브랜치에 커밋`,
      check: onRef(BRANCH),
      solve: [
        { sh: `git switch -c ${BRANCH}` },
        { edit: { file: PATH, find: SERVICE_BUG, replace: SERVICE_FIX } },
        { sh: `git add ${PATH}` },
        { sh: 'git commit -m "fix: 재고 이동을 한 트랜잭션으로"' },
      ],
    },
    {
      label: 'main 에 머지',
      check: onRef('main'),
      solve: [{ sh: 'git switch main' }, { sh: `git merge ${BRANCH}` }],
    },
    {
      label: `main 의 CHANGELOG.md 에 "- 1.4.1 재고 이동을 한 트랜잭션으로 (중간 실패 시 롤백)" 한 줄 더해 커밋하고 ${TAG} 태그`,
      check: [
        { git: { ref: TAG, file: 'CHANGELOG.md', equals: NOTE_FIXED } },
        { git: { ref: TAG, file: PATH, equals: FIXED } },
      ],
      solve: [
        { sh: 'echo "- 1.4.1 재고 이동을 한 트랜잭션으로 (중간 실패 시 롤백)" >> CHANGELOG.md' },
        { sh: 'git add CHANGELOG.md' },
        { sh: 'git commit -m "docs: 1.4.1 변경 기록"' },
        { sh: `git tag ${TAG}` },
      ],
    },
  ],
  prize: 1_000_000,
  mastery: 7,
  badge: '롤백 지킴이',
  done: '빼기 · 넣기 · 이력이 같이 되거나 같이 안 되거나. 트랜잭션은 그 약속이에요. 태그까지 깔끔해요.',
}
