import { describe, it, expect, jest, beforeEach } from '@jest/globals';

interface UserRow { id: string; username: string; password: string }
interface GroupRow { id: string; name: string; rowid: number }
interface MemberRow { group_id: string; username: string }
interface ExpenseRow {
  id: string; title: string; amount: number; category: string; date: string;
  paid_by: string; owner_username: string; group_id: string | null;
  is_settlement: number; split_pending: number; settles_expense_id: string | null;
}
interface SplitRow { expense_id: string; username: string; owed_amount: number }
interface MerchantRow { username: string; merchant: string; category: string }

// In-memory mock of expo-sqlite to test full end-to-end database and splitting workflows
jest.mock('expo-sqlite', () => {
  const mockState = {
    users: [] as UserRow[], groups: [] as GroupRow[], members: [] as MemberRow[],
    expenses: [] as ExpenseRow[], splits: [] as SplitRow[], merchants: [] as MerchantRow[], nextRowId: 1,
  };

  const mockDb = {
    __reset: () => {
      mockState.users = []; mockState.groups = []; mockState.members = [];
      mockState.expenses = []; mockState.splits = []; mockState.merchants = []; mockState.nextRowId = 1;
    },
    execSync: jest.fn(),
    withTransactionSync: (fn: () => void) => fn(),
    runSync: (sql: string, params: any[] = []) => {
      const normalized = sql.trim().toUpperCase();
      if (normalized.startsWith('INSERT INTO USERS') || normalized.startsWith('INSERT OR IGNORE INTO USERS')) {
        const [id, username, password] = params;
        if (mockState.users.some((u) => u.username === username)) {
          if (!normalized.includes('IGNORE')) throw new Error('UNIQUE constraint failed');
          return;
        }
        mockState.users.push({ id, username, password });
      } else if (normalized.startsWith('INSERT INTO GROUPS')) {
        const [id, name] = params;
        mockState.groups.push({ id, name, rowid: mockState.nextRowId++ });
      } else if (normalized.startsWith('INSERT INTO GROUP_MEMBERS')) {
        const [group_id, username] = params;
        if (mockState.members.some((m) => m.group_id === group_id && m.username === username)) {
          throw new Error('UNIQUE constraint failed');
        }
        mockState.members.push({ group_id, username });
      } else if (normalized.startsWith('DELETE FROM GROUP_MEMBERS')) {
        const [group_id, username] = params;
        mockState.members = mockState.members.filter((m) => !(m.group_id === group_id && m.username === username));
      } else if (normalized.startsWith('INSERT INTO EXPENSES')) {
        const [ id, title, amount, category, date, paid_by, owner_username, group_id = null, is_settlement = 0, split_pending = 0, settles_expense_id = null ] = params;
        mockState.expenses.push({ id, title, amount, category, date, paid_by, owner_username, group_id, is_settlement, split_pending, settles_expense_id });
      } else if (normalized.startsWith('INSERT INTO EXPENSE_SPLITS')) {
        const [expense_id, username, owed_amount] = params;
        mockState.splits.push({ expense_id, username, owed_amount });
      } else if (normalized.startsWith('DELETE FROM EXPENSE_SPLITS')) {
        mockState.splits = mockState.splits.filter((s) => s.expense_id !== params[0]);
      } else if (normalized.startsWith('DELETE FROM EXPENSES')) {
        mockState.expenses = mockState.expenses.filter((e) => e.id !== params[0]);
      } else if (normalized.startsWith('UPDATE EXPENSES SET SETTLES_EXPENSE_ID')) {
        mockState.expenses.forEach((e) => { if (e.settles_expense_id === params[0]) e.settles_expense_id = null; });
      } else if (normalized.startsWith('INSERT OR REPLACE INTO MERCHANT_CATEGORIES')) {
        mockState.merchants = mockState.merchants.filter((m) => !(m.username === params[0] && m.merchant === params[1]));
        mockState.merchants.push({ username: params[0], merchant: params[1], category: params[2] });
      }
    },
    getFirstSync: (sql: string, params: any[] = []) => {
      const normalized = sql.trim().toUpperCase();
      if (normalized.includes('FROM USERS WHERE USERNAME = ? AND PASSWORD = ?')) return mockState.users.find((u) => u.username === params[0] && u.password === params[1]) ?? null;
      if (normalized.includes('FROM USERS WHERE USERNAME = ?')) return mockState.users.find((u) => u.username === params[0]) ?? null;
      return null;
    },
    getAllSync: (sql: string, params: any[] = []) => {
      const normalized = sql.trim().toUpperCase();
      if (normalized.startsWith('PRAGMA TABLE_INFO')) return [{ name: 'split_pending' }, { name: 'settles_expense_id' }];
      if (normalized.includes('FROM GROUPS G')) {
        const joinedIds = mockState.members.filter((m) => m.username === params[0]).map((m) => m.group_id);
        return mockState.groups.filter((g) => joinedIds.includes(g.id));
      }
      if (normalized.includes('FROM GROUP_MEMBERS GM')) {
        return mockState.members.filter((m) => m.group_id === params[0]).map((m) => {
            const total_spent = mockState.expenses.filter((e) => e.group_id === params[0] && e.paid_by === m.username && e.is_settlement === 0).reduce((sum, e) => sum + e.amount, 0);
            const total_paid = mockState.expenses.filter((e) => e.group_id === params[0] && e.paid_by === m.username && e.split_pending === 0).reduce((sum, e) => sum + e.amount, 0);
            const groupExpIds = new Set(mockState.expenses.filter((e) => e.group_id === params[0] && e.split_pending === 0).map((e) => e.id));
            const total_owed = mockState.splits.filter((s) => groupExpIds.has(s.expense_id) && s.username === m.username).reduce((sum, s) => sum + s.owed_amount, 0);
            return { username: m.username, total_spent, total_paid, total_owed };
        });
      }
      if (normalized.includes('FROM EXPENSES WHERE GROUP_ID = ?')) return mockState.expenses.filter((e) => e.group_id === params[0]).reverse();
      if (normalized.includes('FROM EXPENSE_SPLITS WHERE EXPENSE_ID = ?')) return mockState.splits.filter((s) => s.expense_id === params[0]);
      if (normalized.includes('FROM EXPENSES E')) {
        return mockState.expenses.filter((e) => (e.owner_username === params[0] && e.group_id === null) || (e.group_id !== null && e.paid_by === params[0]) || (e.is_settlement === 1 && mockState.splits.some((s) => s.expense_id === e.id && s.username === params[0]))).map((e) => ({ ...e, personal_amount: e.is_settlement === 1 && e.paid_by !== params[0] ? -e.amount : e.amount }));
      }
      if (normalized.includes('FROM MERCHANT_CATEGORIES')) return mockState.merchants.filter((m) => m.username === params[0]);
      return [];
    },
  };
  return { openDatabaseSync: () => mockDb };
});

import * as SQLite from 'expo-sqlite';
import {
  initDatabase, registerUser, loginUser, createGroup, addMemberToGroup, getUserGroups,
  addExpenseToDB, getExpensesForUser, addGroupExpenseWithSplits, settleUpInGroup,
  deleteExpenseFromDB, saveMerchantCategory, getSavedCategories,
} from '../src/db/database';

describe('End-to-end functional workflows (Auth, Expenses, Group Splits & Debt Simplification)', () => {
  beforeEach(() => {
    const db: any = SQLite.openDatabaseSync('commoncents_v4.db');
    db.__reset();
    initDatabase();
  });

  // Test registering account instances, preventing duplicate usernames, and authenticating credentials
  it('registers fresh users, blocks duplicate usernames, and validates login credentials', () => {
    expect(registerUser('leo', 'secret123')).toBe(true);
    expect(registerUser('leo', 'otherpass')).toBe(false);
    expect(loginUser('leo', 'secret123')).toBe(true);
    expect(loginUser('leo', 'wrongpass')).toBe(false);
  });

  // Verify behavior for a freshly registered user with no groups yet
  it('returns empty group list for a freshly registered user with no groups', () => {
    registerUser('freshuser', '123');
    expect(getUserGroups('freshuser')).toEqual([]);
  });

  // Verify that adding an existing member to a group safely rejects the action
  it('rejects adding a member that is already present in the group', () => {
    registerUser('leo', '123');
    createGroup('Test Group', 'leo');
    const group = getUserGroups('leo')[0];
    
    // Attempting to add the creator (leo) again should fail gracefully
    expect(addMemberToGroup(group.id, 'leo')).toBe(false);
  });

  // Test creating personal expenses and retrieving user-scoped expense history
  it('records and retrieves personal expenses for a logged-in user', () => {
    registerUser('leo', '123');
    addExpenseToDB({ id: 'exp-1', title: 'T&T Supermarket', amount: 42.5, category: 'Groceries', date: 'Dec 1, 2026', paid_by: 'leo', owner_username: 'leo', group_id: null });
    
    const expenses = getExpensesForUser('leo');
    expect(expenses).toHaveLength(1);
    expect(expenses[0].title).toBe('T&T Supermarket');
  });

  // Verify empty title handling does not crash the DB layer when inserting fresh expenses
  it('safely inserts and handles expenses with empty or whitespace-only titles', () => {
    registerUser('leo', '123');
    addExpenseToDB({ id: 'exp-empty', title: '   ', amount: 15.0, category: 'Other', date: 'Dec 1, 2026', paid_by: 'leo', owner_username: 'leo', group_id: null });
    
    const expenses = getExpensesForUser('leo');
    expect(expenses[0].title).toBe('   ');
  });

  // Test full group expense splitting, debt netting across members, and settle-up flow
  it('calculates multi-member net balances, simplifies debts, and updates balances after settle up', () => {
    registerUser('leo', '123'); registerUser('stan', '123'); registerUser('dael', '123');
    createGroup('BCIT Capstone Trip', 'leo');
    const group = getUserGroups('leo')[0];
    addMemberToGroup(group.id, 'stan'); addMemberToGroup(group.id, 'dael');

    addGroupExpenseWithSplits(
      { id: 'grp-exp-1', title: 'Airbnb Stay', amount: 90, category: 'Other', date: 'Dec 1, 2026', paid_by: 'leo', owner_username: 'leo', group_id: group.id, split_pending: 0 },
      [ { username: 'leo', owed_amount: 30 }, { username: 'stan', owed_amount: 30 }, { username: 'dael', owed_amount: 30 } ]
    );

    let updatedGroup = getUserGroups('leo')[0];
    expect(updatedGroup.debts).toEqual([
      { from: 'stan', to: 'leo', amount: 30 },
      { from: 'dael', to: 'leo', amount: 30 },
    ]);

    settleUpInGroup(group.id, 'stan', 'leo', 30);
    updatedGroup = getUserGroups('leo')[0];
    expect(updatedGroup.debts).toEqual([
      { from: 'dael', to: 'leo', amount: 30 },
    ]);
  });

  // Test excluding unassigned group expenses from debt calculations until splits are finalized
  it('excludes split_pending expenses from group debts until splits are assigned', () => {
    registerUser('leo', '123'); registerUser('stan', '123');
    createGroup('Roommates', 'leo');
    const group = getUserGroups('leo')[0];
    addMemberToGroup(group.id, 'stan');

    addGroupExpenseWithSplits(
      { id: 'pending-1', title: 'Costco', amount: 120, category: 'Groceries', date: 'Dec 1, 2026', paid_by: 'leo', owner_username: 'leo', group_id: group.id, split_pending: 1 }, []
    );
    expect(getUserGroups('leo')[0].debts).toEqual([]);
  });

  // Test deleting a group expense and verifying that member balances recalculate cleanly
  it('deletes a group expense and recalculates member balances to zero', () => {
    registerUser('leo', '123'); registerUser('stan', '123');
    createGroup('Lunch Club', 'leo');
    const group = getUserGroups('leo')[0];
    addMemberToGroup(group.id, 'stan');

    addGroupExpenseWithSplits(
      { id: 'del-exp-1', title: 'Sushi', amount: 40, category: 'Food', date: 'Dec 1, 2026', paid_by: 'leo', owner_username: 'leo', group_id: group.id, split_pending: 0 },
      [ { username: 'leo', owed_amount: 20 }, { username: 'stan', owed_amount: 20 } ]
    );

    deleteExpenseFromDB('del-exp-1');
    expect(getUserGroups('leo')[0].debts).toEqual([]);
  });

  // Test saving and retrieving user-specific merchant category preferences independently
  it('persists and retrieves saved merchant category overrides per user', () => {
    saveMerchantCategory('leo', 'Save-On-Foods', 'Groceries');
    expect(getSavedCategories('leo')).toEqual({ 'save-on-foods': 'Groceries' });
  });
});

