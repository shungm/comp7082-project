import type { DebtSummary, Group, GroupExpenseItem, SettlementPath } from '../types/expense';

type DebtGraph = Map<string, Map<string, number>>;
export type RoutedDebt = DebtSummary & { paths: SettlementPath[] };

const toCents = (amount: number) => Math.round(amount * 100);

function changeDebt(graph: DebtGraph, from: string, to: string, cents: number) {
  const sender = graph.get(from);
  const receiver = graph.get(to);
  if (!sender || !receiver || from === to) return;

  const balance = (sender.get(to) ?? 0) + cents;
  sender.set(to, balance);
  receiver.set(from, -balance);
}

function reducePath(graph: DebtGraph, { users, cents }: SettlementPath) {
  for (let index = 1; index < users.length; index++) {
    changeDebt(graph, users[index - 1], users[index], -cents);
  }
}

function findPath(graph: DebtGraph, from: string, matches: (user: string) => boolean) {
  const queue = [[from]];
  const seen = new Set([from]);

  for (const path of queue) {
    const last = path[path.length - 1];
    if (last !== from && matches(last)) return path;

    for (const [next, balance] of graph.get(last) ?? []) {
      if (balance <= 0 || seen.has(next)) continue;
      seen.add(next);
      queue.push([...path, next]);
    }
  }
}

function pathCapacity(graph: DebtGraph, users: string[]) {
  return Math.min(...users.slice(1).map((user, i) => graph.get(users[i])?.get(user) ?? 0));
}

export function readSettlementPaths(value?: string | null): SettlementPath[] {
  if (!value) return [];
  try {
    return JSON.parse(value) as SettlementPath[];
  } catch {
    return [];
  }
}

export function getSettlementBalances(expenses: GroupExpenseItem[], group: Group) {
  const graph: DebtGraph = new Map(group.members.map(({ username }) => [username, new Map()]));

  // Replay oldest to newest so older simplified payments can use the debt paths
  // that existed when the payment was recorded.
  for (const expense of [...expenses].reverse()) {
    if (expense.split_pending === 1) continue;

    const paths = readSettlementPaths(expense.settlement_paths);
    if (expense.is_settlement === 1 && paths.length > 0) {
      paths.forEach((path) => reducePath(graph, path));
      continue;
    }

    for (const split of expense.splits) {
      const isPayment = expense.is_settlement === 1;
      const from = isPayment ? expense.paid_by : split.username;
      const to = isPayment ? split.username : expense.paid_by;
      let cents = toCents(split.owed_amount);

      if (isPayment && expense.is_simplified_settlement === 1) {
        // Payments created before paths were stored can be matched against prior debts.
        while (cents > 0) {
          const users = findPath(graph, from, (user) => user === to);
          if (!users) break;
          const allocated = Math.min(cents, pathCapacity(graph, users));
          reducePath(graph, { users, cents: allocated });
          cents -= allocated;
        }
      }
      changeDebt(graph, from, to, isPayment ? -cents : cents);
    }
  }

  const direct: DebtSummary[] = [];
  const net = new Map<string, number>();

  for (const [from, balances] of graph) {
    let total = 0;
    for (const [to, cents] of balances) {
      total += cents;
      if (cents > 0) direct.push({ from, to, amount: cents / 100 });
    }
    net.set(from, total);
  }

  const suggestions = new Map<string, RoutedDebt>();
  for (const from of net.keys()) {
    let outgoing = net.get(from) ?? 0;
    while (outgoing > 0) {
      const users = findPath(graph, from, (user) => (net.get(user) ?? 0) < 0);
      if (!users) break;
      const to = users[users.length - 1];
      const incoming = -(net.get(to) ?? 0);
      const cents = Math.min(outgoing, incoming, pathCapacity(graph, users));
      const key = JSON.stringify([from, to]);
      const suggestion = suggestions.get(key) ?? { from, to, amount: 0, paths: [] };

      suggestion.paths.push({ users, cents });
      suggestion.amount = (toCents(suggestion.amount) + cents) / 100;
      suggestions.set(key, suggestion);
      reducePath(graph, { users, cents });
      outgoing -= cents;
      net.set(from, outgoing);
      net.set(to, cents - incoming);
    }
  }

  return { direct, simplified: [...suggestions.values()] };
}

export function allocateSettlement(paths: SettlementPath[], cents: number): SettlementPath[] {
  const allocated: SettlementPath[] = [];
  for (const path of paths) {
    if (cents <= 0) break;
    const portion = Math.min(cents, path.cents);
    allocated.push({ users: path.users, cents: portion });
    cents -= portion;
  }
  return allocated;
}
