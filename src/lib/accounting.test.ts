import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bpsToPercentString,
  formatPaiseToInr,
  milliToSharesString,
  paiseToInputString,
  parseInrToPaise,
  parsePercentToBps,
  parseSharesToMilli,
} from './paise';
import { computeSplits } from './splits';
import { computeGroupSummary, computeMemberBalances, simplifyDebts } from './balances';
import { buildGroupLedgerCsv, escapeCsvCell } from './csv';
import { isValidDateString, isValidId, validateInviteCode } from './validation';
import { Expense, Group, GroupMember, Settlement } from '../types/models';

test('parseInrToPaise converts INR strings without floating-point drift', () => {
  assert.equal(parseInrToPaise('19.99'), 1999);
  assert.equal(parseInrToPaise('100'), 10000);
  assert.equal(parseInrToPaise('₹1,23,456.5'), 12345650);
  assert.equal(parseInrToPaise('0.01'), 1);
  assert.equal(parseInrToPaise('0'), 0);
  assert.equal(parseInrToPaise('10.123'), null);
  assert.equal(parseInrToPaise('-50'), null);
  assert.equal(parseInrToPaise('abc'), null);
  assert.equal(parseInrToPaise(''), null);
});

test('formatPaiseToInr formats Indian numbering groups accurately', () => {
  assert.equal(formatPaiseToInr(12345678), '₹1,23,456.78');
  assert.equal(formatPaiseToInr(10000000), '₹1,00,000.00');
  assert.equal(formatPaiseToInr(-5050), '−₹50.50');
  assert.equal(formatPaiseToInr(5050, { showSign: true }), '+₹50.50');
  assert.equal(formatPaiseToInr(10000, { hideZeroDecimals: true }), '₹100');
  assert.equal(paiseToInputString(125050), '1250.50');
  assert.equal(paiseToInputString(125000), '1250');
});

test('percentage bps and milli-shares parsing stay exact', () => {
  assert.equal(parsePercentToBps('33.33'), 3333);
  assert.equal(parsePercentToBps('100'), 10000);
  assert.equal(parsePercentToBps('100.01'), null);
  assert.equal(bpsToPercentString(3333), '33.33');
  assert.equal(bpsToPercentString(5000), '50');
  assert.equal(parseSharesToMilli('1.5'), 1500);
  assert.equal(parseSharesToMilli('2'), 2000);
  assert.equal(milliToSharesString(1500), '1.5');
});

test('computeSplits equal distributes remainder paise deterministically', () => {
  const r1 = computeSplits({
    totalPaise: 10000, // ₹100.00 / 3 = 3333 + 1 remainder
    mode: 'equal',
    participantIds: ['c', 'a', 'b'],
    rawInputs: {},
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.remainderPaise, 1);
  assert.deepEqual(
    r1.splits.map((s) => [s.memberId, s.amountPaise]),
    [
      ['a', 3334],
      ['b', 3333],
      ['c', 3333],
    ]
  );
  assert.equal(r1.splits.reduce((acc, s) => acc + s.amountPaise, 0), 10000);

  // Order invariance: shuffling participants produces identical allocation
  const r2 = computeSplits({
    totalPaise: 10000,
    mode: 'equal',
    participantIds: ['b', 'c', 'a'],
    rawInputs: {},
  });
  assert.deepEqual(r2.splits, r1.splits);
});

test('computeSplits exact validates sum strictly equals totalPaise', () => {
  const bad = computeSplits({
    totalPaise: 10000,
    mode: 'exact',
    participantIds: ['a', 'b'],
    rawInputs: { a: '60', b: '39.99' },
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.difference, 1);

  const ok = computeSplits({
    totalPaise: 10000,
    mode: 'exact',
    participantIds: ['a', 'b'],
    rawInputs: { a: '60.01', b: '39.99' },
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.splits.reduce((acc, s) => acc + s.amountPaise, 0), 10000);
});

test('computeSplits percentage validates 100.00% exactly and handles remainder paise', () => {
  const notHundred = computeSplits({
    totalPaise: 10000,
    mode: 'percentage',
    participantIds: ['a', 'b', 'c'],
    rawInputs: { a: '33.33', b: '33.33', c: '33.33' },
  });
  assert.equal(notHundred.ok, false);
  assert.equal(notHundred.difference, 1);

  const exactHundred = computeSplits({
    totalPaise: 10001,
    mode: 'percentage',
    participantIds: ['a', 'b', 'c'],
    rawInputs: { a: '33.34', b: '33.33', c: '33.33' },
  });
  assert.equal(exactHundred.ok, true);
  assert.equal(exactHundred.splits.reduce((acc, s) => acc + s.amountPaise, 0), 10001);
});

test('computeSplits shares allocates proportionally with largest-remainder rule', () => {
  const res = computeSplits({
    totalPaise: 10000,
    mode: 'shares',
    participantIds: ['a', 'b', 'c'],
    rawInputs: { a: '2', b: '1', c: '1' },
  });
  assert.equal(res.ok, true);
  assert.deepEqual(
    res.splits.map((s) => [s.memberId, s.amountPaise]),
    [
      ['a', 5000],
      ['b', 2500],
      ['c', 2500],
    ]
  );

  const uneven = computeSplits({
    totalPaise: 10000,
    mode: 'shares',
    participantIds: ['a', 'b', 'c'],
    rawInputs: { a: '1.5', b: '1', c: '0.5' },
  });
  assert.equal(uneven.ok, true);
  assert.equal(uneven.splits.reduce((acc, s) => acc + s.amountPaise, 0), 10000);
});

test('balances and simplifyDebts settle all members to exact zero with minimal transfers', () => {
  const members: GroupMember[] = [
    { id: 'u1', groupId: 'g1', displayName: 'Aarav', linkedUid: 'u1', role: 'owner', isVirtual: false, addedBy: 'u1' },
    { id: 'm2', groupId: 'g1', displayName: 'Diya', linkedUid: '', role: 'member', isVirtual: true, addedBy: 'u1' },
    { id: 'm3', groupId: 'g1', displayName: 'Kabir', linkedUid: '', role: 'member', isVirtual: true, addedBy: 'u1' },
  ];

  const expenses: Expense[] = [
    {
      id: 'e1',
      groupId: 'g1',
      title: 'Electricity',
      amountPaise: 30000,
      currency: 'INR',
      category: 'utilities',
      paidByMemberId: 'u1',
      date: '2026-12-01',
      splitMode: 'equal',
      splits: [
        { memberId: 'u1', amountPaise: 10000, inputValue: 1 },
        { memberId: 'm2', amountPaise: 10000, inputValue: 1 },
        { memberId: 'm3', amountPaise: 10000, inputValue: 1 },
      ],
      notes: '',
      createdBy: 'u1',
    },
    {
      id: 'e2',
      groupId: 'g1',
      title: 'Vegetables',
      amountPaise: 10000,
      currency: 'INR',
      category: 'groceries',
      paidByMemberId: 'm2',
      date: '2026-12-02',
      splitMode: 'equal',
      splits: [
        { memberId: 'u1', amountPaise: 3334, inputValue: 1 },
        { memberId: 'm2', amountPaise: 3333, inputValue: 1 },
        { memberId: 'm3', amountPaise: 3333, inputValue: 1 },
      ],
      notes: '',
      createdBy: 'u1',
    },
  ];

  // Partial settlement from Kabir to Aarav of ₹50.00
  const settlements: Settlement[] = [
    {
      id: 's1',
      groupId: 'g1',
      fromMemberId: 'm3',
      toMemberId: 'u1',
      amountPaise: 5000,
      currency: 'INR',
      date: '2026-12-03',
      method: 'upi',
      notes: 'Partial',
      createdBy: 'u1',
    },
  ];

  const balances = computeMemberBalances(members, expenses, settlements);
  const netSum = balances.reduce((acc, b) => acc + b.netPaise, 0);
  assert.equal(netSum, 0);

  const transfers = simplifyDebts(balances);
  assert.ok(transfers.length <= 2);

  // Verify applying transfers zeros every single member balance
  const after = new Map(balances.map((b) => [b.memberId, b.netPaise]));
  for (const t of transfers) {
    assert.ok(t.amountPaise > 0);
    assert.notEqual(t.fromMemberId, t.toMemberId);
    after.set(t.fromMemberId, (after.get(t.fromMemberId) ?? 0) + t.amountPaise);
    after.set(t.toMemberId, (after.get(t.toMemberId) ?? 0) - t.amountPaise);
  }
  for (const val of after.values()) {
    assert.equal(val, 0);
  }

  const summary = computeGroupSummary(members, expenses, settlements, 'u1');
  assert.equal(summary.totalSpentPaise, 40000);
  assert.equal(summary.currentUserMemberId, 'u1');
  assert.equal(summary.currentUserNetPaise, 11666);
});

test('CSV export neutralizes formula injection and formats amounts', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('Milk, Bread "Large"'), '"Milk, Bread ""Large"""');

  const group: Group = {
    id: 'g1',
    name: 'Indiranagar Flat',
    description: '',
    category: 'flat',
    currency: 'INR',
    inviteCode: 'ABCDE-23456',
    createdBy: 'u1',
    memberUids: ['u1'],
  };
  const members: GroupMember[] = [
    { id: 'u1', groupId: 'g1', displayName: 'Aarav', linkedUid: 'u1', role: 'owner', isVirtual: false, addedBy: 'u1' },
  ];
  const expenses: Expense[] = [
    {
      id: 'e1',
      groupId: 'g1',
      title: 'Water can',
      amountPaise: 9050,
      currency: 'INR',
      category: 'household',
      paidByMemberId: 'u1',
      date: '2026-12-05',
      splitMode: 'equal',
      splits: [{ memberId: 'u1', amountPaise: 9050, inputValue: 1 }],
      notes: '20L',
      createdBy: 'u1',
    },
  ];
  const csv = buildGroupLedgerCsv({ group, members, expenses, settlements: [] });
  assert.ok(csv.includes('90.50'));
  assert.ok(csv.includes('Water can'));
  assert.ok(csv.includes('Aarav: 90.50'));
});

test('validation helpers match blueprint regexes', () => {
  assert.equal(isValidId('grp_abc123-XYZ'), true);
  assert.equal(isValidId('bad id with spaces'), false);
  assert.equal(isValidDateString('2026-12-20'), true);
  assert.equal(isValidDateString('2026-02-30'), false);
  assert.equal(validateInviteCode('ABCDE-23456'), null);
  assert.notEqual(validateInviteCode('short'), null);
});
