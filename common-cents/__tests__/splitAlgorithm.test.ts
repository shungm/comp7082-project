import { describe, it, expect } from '@jest/globals';

// --- CORE ALGORITHMS EXTRACTED FOR PURE UNIT TESTING ---

// 1. Equal Split Algorithm
// Handles remainder cents perfectly so the sum always matches the total.
const calculateEqualSplit = (totalValue: number, memberCount: number): number[] => {
  if (memberCount <= 0) return [];
  const totalCents = Math.round(totalValue * 100);
  
  // Used Math.trunc instead of Math.floor to correctly handle negative amounts (refunds)
  const baseCents = Math.trunc(totalCents / memberCount);
  const remainderCents = totalCents - baseCents * memberCount;

  return Array.from({ length: memberCount }).map((_, idx) => {
    return (baseCents + (idx < Math.abs(remainderCents) ? Math.sign(totalValue) : 0)) / 100;
  });
};

// 2. Percentage Split Algorithm
const calculatePercentageSplit = (totalValue: number, percentages: number[]): number[] => {
  if (percentages.length === 0) return [];
  return percentages.map((pct) => {
    return Math.round(totalValue * (pct / 100) * 100) / 100;
  });
};

// 3. Debt Simplification Algorithm (Group Netting)
// Matches debtors with creditors to minimize the total number of transactions.
interface MemberBalance { username: string; net_balance: number }
interface DebtSummary { from: string; to: string; amount: number }

const simplifyDebts = (members: MemberBalance[]): DebtSummary[] => {
  const debtors = members
    .filter((m) => m.net_balance < -0.009)
    .map((m) => ({ username: m.username, amount: Math.abs(m.net_balance) }))
    .sort((a, b) => b.amount - a.amount);

  const creditors = members
    .filter((m) => m.net_balance > 0.009)
    .map((m) => ({ username: m.username, amount: m.net_balance }))
    .sort((a, b) => b.amount - a.amount);

  const debts: DebtSummary[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const settled = Math.min(debtor.amount, creditor.amount);
    const rounded = Math.round(settled * 100) / 100;

    if (rounded > 0) {
      debts.push({
        from: debtor.username,
        to: creditor.username,
        amount: rounded,
      });
    }

    debtor.amount -= settled;
    creditor.amount -= settled;

    if (debtor.amount < 0.009) i++;
    if (creditor.amount < 0.009) j++;
  }

  return debts;
};

// --- UNIT TESTS ---

describe('Group Split & Debt Simplification Math Algorithms', () => {
  describe('Equal Split Algorithm', () => {

    // Test that clean divisions result in perfectly equal amounts with no remainders.
    it('handles perfect division without remainders', () => {
      expect(calculateEqualSplit(15.00, 3)).toEqual([5.00, 5.00, 5.00]);
    });

    // Test that remainder cents (e.g., $10.00 / 3 = 1 penny left) are correctly added to the first member.
    it('distributes remainder cents correctly when dividing $10.00 by 3', () => {
      const splits = calculateEqualSplit(10.00, 3);
      expect(splits).toEqual([3.34, 3.33, 3.33]);
      const sum = splits.reduce((acc, val) => acc + val, 0);
      expect(sum).toBeCloseTo(10.00);
    });

    // Test that extremely large amounts can be split correctly without integer overflow or rounding errors.
    it('distributes remainder cents correctly when dividing large amounts', () => {
      const splits = calculateEqualSplit(1000.00, 3);
      expect(splits).toEqual([333.34, 333.33, 333.33]);
    });

    // Test that tiny amounts like 1 cent can be split, assigning the $0.01 to the first person and $0.00 to others.
    it('allocates extreme micro amounts safely (e.g., $0.01 split by 3 people)', () => {
      const splits = calculateEqualSplit(0.01, 3);
      expect(splits).toEqual([0.01, 0.00, 0.00]);
    });

    // Test that negative amounts (such as refunds or discounts) are split and rounded correctly below zero.
    it('handles negative amounts appropriately (e.g., splitting a refund)', () => {
      const splits = calculateEqualSplit(-10.00, 3);
      expect(splits).toEqual([-3.34, -3.33, -3.33]);
    });

    // Test that a group of exactly 1 member simply returns the full amount.
    it('handles 1 member group correctly', () => {
      expect(calculateEqualSplit(42.50, 1)).toEqual([42.50]);
    });

    // Test that passing zero or negative member counts returns an empty array instead of crashing.
    it('returns empty array when member count is zero or negative', () => {
      expect(calculateEqualSplit(10.00, 0)).toEqual([]);
      expect(calculateEqualSplit(10.00, -2)).toEqual([]);
    });

    // Test that a $0.00 total expense is properly split into $0.00 for all members.
    it('handles zero amount splits safely', () => {
      expect(calculateEqualSplit(0, 4)).toEqual([0, 0, 0, 0]);
    });
  });

  describe('Percentage Split Algorithm', () => {
    // Test that normal percentage arrays calculate exact correct dollar shares.
    it('calculates correct amounts based on standard custom percentages', () => {
      expect(calculatePercentageSplit(200.00, [50, 30, 20])).toEqual([100.00, 60.00, 40.00]);
    });

    // Test that percentage results correctly round to the nearest cent without drifting.
    it('rounds correctly when percentages create fractional cents', () => {
      expect(calculatePercentageSplit(10.00, [33.3, 33.3, 33.4])).toEqual([3.33, 3.33, 3.34]);
    });

    // Test edge cases where one member takes the full burden (100%) and others take 0%.
    it('handles cases where one person pays 100% and others pay 0%', () => {
      expect(calculatePercentageSplit(50.00, [100, 0, 0])).toEqual([50.00, 0, 0]);
    });

    // Test that percentages apply correctly to negative totals (like group refunds).
    it('safely calculates percentages of a negative total amount (refunds)', () => {
      expect(calculatePercentageSplit(-50.00, [60, 40])).toEqual([-30.00, -20.00]);
    });

    // Test that percentage splits for a $0.00 total return an array of zeros.
    it('handles zero amount total safely', () => {
      expect(calculatePercentageSplit(0, [50, 50])).toEqual([0, 0]);
    });

    // Test that passing an empty percentage array returns an empty results array.
    it('returns empty array when given an empty percentage list', () => {
      expect(calculatePercentageSplit(100.00, [])).toEqual([]);
    });
  });

  describe('Debt Simplification Algorithm (Group Netting)', () => {
    
    // Test the simplest debt scenario: exactly one debtor and one creditor.
    it('creates a single debt when one person owes another', () => {
      const members = [
        { username: 'leo', net_balance: 50.00 },
        { username: 'stan', net_balance: -50.00 },
      ];
      expect(simplifyDebts(members)).toEqual([
        { from: 'stan', to: 'leo', amount: 50.00 },
      ]);
    });

    // Test resolving a chain of debts (A owes B, B owes C) into a single direct payment (A owes C).
    it('simplifies intermediate middle-man debts (A owes B, B owes C -> A owes C)', () => {
      const members = [
        { username: 'leo', net_balance: 50.00 },
        { username: 'stan', net_balance: 0.00 },
        { username: 'dael', net_balance: -50.00 },
      ];
      expect(simplifyDebts(members)).toEqual([
        { from: 'dael', to: 'leo', amount: 50.00 },
      ]);
    });

    // Test simplifying a long sequence of payments into a single repayment from the original source to the final receiver.
    it('collapses a long debt chain (A->B->C->D->E) into a single direct payment (A->E)', () => {
      const members = [
        { username: 'A', net_balance: -100.00 },
        { username: 'B', net_balance: 0.00 },
        { username: 'C', net_balance: 0.00 },
        { username: 'D', net_balance: 0.00 },
        { username: 'E', net_balance: 100.00 },
      ];
      expect(simplifyDebts(members)).toEqual([
        { from: 'A', to: 'E', amount: 100.00 },
      ]);
    });

    // Test optimizing multiple debts by pairing the largest debtors with the largest creditors first.
    it('resolves complex multi-party debts optimally matching largest debts first', () => {
      const members = [
        { username: 'A', net_balance: 60.00 },
        { username: 'B', net_balance: 40.00 },
        { username: 'C', net_balance: -70.00 },
        { username: 'D', net_balance: -30.00 },
      ];
      const debts = simplifyDebts(members);
      expect(debts).toEqual([
        { from: 'C', to: 'A', amount: 60.00 },
        { from: 'C', to: 'B', amount: 10.00 },
        { from: 'D', to: 'B', amount: 30.00 },
      ]);
    });

    // Test that independent debt pairs in the same group are processed without merging unrelated balances.
    it('handles isolated debt pairs independently without crossing them', () => {
      const members = [
        { username: 'A', net_balance: -50.00 },
        { username: 'B', net_balance: 50.00 },
        { username: 'C', net_balance: -20.00 },
        { username: 'D', net_balance: 20.00 },
      ];
      const debts = simplifyDebts(members);
      expect(debts).toContainEqual({ from: 'A', to: 'B', amount: 50.00 });
      expect(debts).toContainEqual({ from: 'C', to: 'D', amount: 20.00 });
    });

    // Test consolidating payments when one person paid for everyone else.
    it('handles cases with multiple debtors and one centralized creditor', () => {
      const members = [
        { username: 'A', net_balance: 100.00 },
        { username: 'B', net_balance: -25.00 },
        { username: 'C', net_balance: -25.00 },
        { username: 'D', net_balance: -50.00 },
      ];
      expect(simplifyDebts(members)).toEqual([
        { from: 'D', to: 'A', amount: 50.00 },
        { from: 'B', to: 'A', amount: 25.00 },
        { from: 'C', to: 'A', amount: 25.00 },
      ]);
    });

    // Test that a group where everyone's net balance is zero produces no required transfers.
    it('cancels out circular debts completely when all balances are net zero', () => {
      const members = [
        { username: 'A', net_balance: 0 },
        { username: 'B', net_balance: 0 },
        { username: 'C', net_balance: 0 },
      ];
      expect(simplifyDebts(members)).toEqual([]);
    });

    // Test filtering out negligible JavaScript floating point errors to avoid creating tiny 1-cent micro-debts.
    it('ignores floating point inaccuracies near zero', () => {
      const members = [
        { username: 'A', net_balance: 0.001 },
        { username: 'B', net_balance: -0.001 },
      ];
      expect(simplifyDebts(members)).toEqual([]);
    });

    // Test passing an empty array of members safely.
    it('returns empty array when given an empty member list', () => {
      expect(simplifyDebts([])).toEqual([]);
    });

    // Test preventing crashes if the database balances are out of sync (e.g., debtors without creditors).
    it('returns empty array gracefully if data is corrupted (only debtors, no creditors)', () => {
      const members = [
        { username: 'A', net_balance: -50.00 },
        { username: 'B', net_balance: -25.00 },
      ];
      expect(simplifyDebts(members)).toEqual([]);
    });
  });
});
