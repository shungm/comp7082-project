export type Screen =
  | 'home'
  | 'add'
  | 'expenses'
  | 'budget'
  | 'groups';

export const CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'Entertainment',
  'Utilities',
  'Other',
] as const;

export type Category = typeof CATEGORIES[number];

export type SplitType = 'equal' | 'percentage' | 'custom';

export interface SettlementPath {
  users: string[];
  cents: number;
}

export interface Expense {
  id: string;
  title: string;
  amount: number;
  category: Category;
  date: string;
  paid_by: string;        // Who paid for it
  owner_username: string; // Whose personal dashboard/record this belongs to
  group_id: string | null;
  personal_amount?: number; // Signed cash movement for the current user.
  split_pending?: number;
  settles_expense_id?: string | null;
  is_simplified_settlement?: number;
  settlement_paths?: string | null;
  is_settlement?: number; // 1 if this record is a Settle Up payment, 0 otherwise
  receipt_uri?: string | null; // Save path for photo when scanning a receipt
}

export interface ExpenseSplit {
  expense_id: string;
  username: string;
  owed_amount: number;
}

export interface GroupExpenseItem extends Expense {
  splits: ExpenseSplit[];
}

export interface DebtSummary {
  from: string;
  to: string;
  amount: number;
}

export interface GroupMember {
  username: string;
  total_spent: number;
  net_balance: number; // Positive = owed money (gets back), Negative = owes money
}

export interface Group {
  id: string;
  name: string;
  members: GroupMember[];
  debts: DebtSummary[];
}
