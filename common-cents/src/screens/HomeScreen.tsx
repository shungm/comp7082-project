import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
  Image,
  ActivityIndicator,
  FlatList,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Expense, Group, Screen } from '../types/expense';
import { BudgetCard } from '../components/BudgetCard';
import { ExpenseRow } from '../components/ExpenseRow';
import { BLUE, DARK, GRAY, currency } from '../constants/theme';
import { useReceiptScanner } from '../components/useReceiptScanner';
import { getGroupExpenses } from '../db/database';
import { ParsedReceipt } from '../components/receiptParser';

interface HomeScreenProps {
  initialPageKey: string;
  onPageChange: (pageKey: string) => void;
  expenses: Expense[];
  currentUser: string;
  userGroups: Group[];
  onNavigate: (s: Screen) => void;
  onOpenGroup: (groupId: string) => void;
  onMoveGroup: (groupId: string, offset: -1 | 1) => void;
  budget: number;
  onSaveBudget: (value: number) => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (id: string) => void;
  onLogout: () => void;
  onReceiptScanned: (data: ParsedReceipt) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  initialPageKey,
  onPageChange,
  expenses,
  currentUser,
  userGroups,
  onNavigate,
  onOpenGroup,
  onMoveGroup,
  budget,
  onSaveBudget,
  onEditExpense,
  onDeleteExpense,
  onLogout,
  onReceiptScanned,
}) => {
  const [pageSize, setPageSize] = useState({ width: 0, height: 0 });
  const { width: pageWidth, height: pageHeight } = pageSize;
  const [isReorderingGroups, setIsReorderingGroups] = useState(false);

  type DashboardPage =
    | { kind: 'personal'; key: string }
    | { kind: 'overview'; key: string }
    | { kind: 'group'; key: string; group: Group };

  const pages: DashboardPage[] = [
    { kind: 'personal', key: 'personal' },
    { kind: 'overview', key: 'overview' },
    ...userGroups.map((group): DashboardPage => ({
      kind: 'group',
      key: `group-${group.id}`,
      group,
    })),
  ];
  const [initialPageIndex] = useState(() => {
    const index = pages.findIndex((page) => page.key === initialPageKey);
    return index >= 0 ? index : 1;
  });
  const [pageIndex, setPageIndex] = useState(initialPageIndex);
  const currentPageIndex = useRef(initialPageIndex);
  const hasDraggedPages = useRef(false);

  const updatePage = (offset: number) => {
    const index = Math.round(offset / pageWidth);
    const page = pages[index];

    if (page && index !== currentPageIndex.current) {
      currentPageIndex.current = index;
      setPageIndex(index);
      onPageChange(page.key);
    }
  };

  const total = expenses.reduce((sum, e) => sum + (e.personal_amount ?? e.amount), 0);
  const { scanReceipt, isScanning } = useReceiptScanner(
    onReceiptScanned,
    currentUser
  );

  // Calculate total owed to user and total user owes across all groups
  let totalOwedToUser = 0;
  let totalUserOwes = 0;

  for (const g of userGroups) {
    const me = g.members.find((m) => m.username === currentUser);
    if (me) {
      if (me.net_balance > 0) totalOwedToUser += me.net_balance;
      if (me.net_balance < 0) totalUserOwes += Math.abs(me.net_balance);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <View style={styles.brand}>
          <Image
            source={require('../../assets/common-cents-icon.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />
          <Text style={styles.brandText}>
            Common<Text style={{ color: BLUE }}>Cents</Text>
          </Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => Alert.alert('Notifications', 'Coming soon')}
          >
            <Feather name="bell" size={22} color={DARK} />
          </Pressable>
          <Pressable onPress={onLogout}>
            <Feather name="log-out" size={23} color="#D95353" />
          </Pressable>
        </View>
      </View>

      <View
        style={styles.pager}
        onLayout={({ nativeEvent: { layout } }) => {
          setPageSize({ width: layout.width, height: layout.height });
        }}
      >
        {pageWidth > 0 && pageHeight > 0 && (
          <FlatList
            style={styles.pager}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            data={pages}
            keyExtractor={(page) => page.key}
            initialScrollIndex={initialPageIndex}
            getItemLayout={(_, index) => ({
              length: pageWidth,
              offset: pageWidth * index,
              index,
            })}
            scrollEventThrottle={16}
            onScrollBeginDrag={() => {
              hasDraggedPages.current = true;
            }}
            onScroll={(event) => {
              if (hasDraggedPages.current) {
                updatePage(event.nativeEvent.contentOffset.x);
              }
            }}
            onMomentumScrollEnd={(event) => {
              updatePage(event.nativeEvent.contentOffset.x);
            }}
            renderItem={({ item }) => (
              <View style={{ width: pageWidth, height: pageHeight }}>
                {item.kind === 'personal' && (
                  <>
                    <BudgetCard
                      total={total}
                      budget={budget}
                      onSaveBudget={onSaveBudget}
                    />

                    <View style={[styles.between, { marginTop: 28 }]}>
                      <Text style={styles.sectionTitle}>Recent Expenses</Text>
                      <Pressable onPress={() => onNavigate('expenses')}>
                        <Text style={styles.link}>See all</Text>
                      </Pressable>
                    </View>

                    <ScrollView style={styles.dashboardList} nestedScrollEnabled>
                      {expenses.length === 0 ? (
                        <View style={styles.empty}>
                          <Feather name="inbox" size={29} color="#9BA8BC" />
                          <Text style={styles.emptyText}>
                            No expenses yet. Add your first expense!
                          </Text>
                        </View>
                      ) : (
                        expenses
                          .slice(0, 5)
                          .map((e) => (
                            <ExpenseRow
                              key={e.id}
                              expense={e}
                              groupName={userGroups.find((group) => group.id === e.group_id)?.name}
                              onEdit={e.group_id && !userGroups.some((group) => group.id === e.group_id)
                                ? undefined : onEditExpense}
                              onDelete={onDeleteExpense}
                            />
                          ))
                      )}
                    </ScrollView>

                    <View style={styles.actionRow}>
                      <Pressable
                        style={[styles.scanButton, isScanning && { opacity: 0.6 }]}
                        onPress={scanReceipt}
                        disabled={isScanning}
                      >
                        {isScanning ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <>
                            <Feather name="camera" size={17} color="#FFFFFF" />
                            <Text style={styles.scanText}>Scan Receipt</Text>
                          </>
                        )}
                      </Pressable>

                      <Pressable
                        style={[styles.addButton, styles.actionButton]}
                        onPress={() => onNavigate('add')}
                      >
                        <Feather name="plus" size={19} color="#FFFFFF" />
                        <Text style={styles.addText}>Add Expense</Text>
                      </Pressable>
                    </View>
                  </>
                )}

                {item.kind === 'overview' && (
                  <>
                    <View style={styles.card}>
                      <Text style={styles.sectionTitle}>Group Balances</Text>
                      <View style={styles.summaryRow}>
                        <View style={styles.summaryBox}>
                          <Text style={styles.summaryLabel}>You are owed</Text>
                          <Text style={[styles.summaryValue, { color: '#338760' }]}>
                            {currency(totalOwedToUser)}
                          </Text>
                        </View>
                        <View style={styles.summaryDivider} />
                        <View style={styles.summaryBox}>
                          <Text style={styles.summaryLabel}>You owe</Text>
                          <Text style={[styles.summaryValue, { color: '#D95353' }]}>
                            {currency(totalUserOwes)}
                          </Text>
                        </View>
                      </View>

                      <Pressable
                        style={styles.addButton}
                        onPress={() => onNavigate('groups')}
                      >
                        <Feather name="users" size={18} color="#FFFFFF" />
                        <Text style={styles.addText}>Open Groups & Settle Up</Text>
                      </Pressable>
                    </View>

                    <View style={[styles.between, { marginTop: 24, marginBottom: 12 }]}>
                      <Text style={styles.sectionTitle}>Your Groups</Text>
                      {userGroups.length > 1 && (
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setIsReorderingGroups((editing) => !editing)}
                        >
                          <Text style={styles.link}>
                            {isReorderingGroups ? 'Done' : 'Reorder'}
                          </Text>
                        </Pressable>
                      )}
                    </View>

                    <ScrollView style={styles.dashboardList} nestedScrollEnabled>
                      {userGroups.length === 0 ? (
                        <View style={styles.empty}>
                          <Feather name="users" size={29} color="#9BA8BC" />
                          <Text style={styles.emptyText}>
                            No groups yet. Tap Open Groups to create one!
                          </Text>
                        </View>
                      ) : (
                        userGroups.map((g, index) => {
                          const me = g.members.find((m) => m.username === currentUser);
                          const net = me ? me.net_balance : 0;
                          return (
                            <View key={g.id} style={styles.quickGroupRow}>
                              <Pressable
                                style={styles.groupRowLink}
                                accessibilityRole="button"
                                disabled={isReorderingGroups}
                                onPress={() => onOpenGroup(g.id)}
                              >
                                <View style={styles.groupBadge}>
                                  <Feather name="users" size={18} color={BLUE} />
                                </View>
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.quickGroupName}>{g.name}</Text>
                                  <Text style={styles.subtext}>
                                    {g.members.length} members
                                  </Text>
                                </View>
                                <Text
                                  style={[
                                    styles.quickGroupBalance,
                                    net > 0.009 && { color: '#338760' },
                                    net < -0.009 && { color: '#D95353' },
                                  ]}
                                >
                                  {net > 0.009
                                    ? `+${currency(net)}`
                                    : net < -0.009
                                    ? `-${currency(Math.abs(net))}`
                                    : g.debts.length ? `Net balance ${currency(0)}` : 'Settled'}
                                </Text>
                              </Pressable>
                              {isReorderingGroups && (
                                <View style={styles.reorderActions}>
                                  {([-1, 1] as const).map((offset) => {
                                    const targetIndex = index + offset;
                                    const disabled =
                                      targetIndex < 0 || targetIndex >= userGroups.length;

                                    return (
                                      <Pressable
                                        key={offset}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Move ${g.name} ${offset < 0 ? 'up' : 'down'}`}
                                        accessibilityState={{ disabled }}
                                        disabled={disabled}
                                        hitSlop={4}
                                        style={styles.reorderButton}
                                        onPress={() => onMoveGroup(g.id, offset)}
                                      >
                                        <Feather
                                          name={offset < 0 ? 'chevron-up' : 'chevron-down'}
                                          size={20}
                                          color={disabled ? '#CBD5E1' : BLUE}
                                        />
                                      </Pressable>
                                    );
                                  })}
                                </View>
                              )}
                            </View>
                          );
                        })
                      )}
                    </ScrollView>
                  </>
                )}

                {item.kind === 'group' && (
                  <GroupDashboard
                    group={item.group}
                    currentUser={currentUser}
                    onOpenGroup={onOpenGroup}
                  />
                )}
              </View>
            )}
          />
        )}
      </View>
      <View
        accessible
        accessibilityLabel={`Page ${pageIndex + 1} of ${pages.length}`}
        style={styles.pageDots}
      >
        {pages.map((page, index) => (
          <View
            key={page.key}
            style={[styles.pageDot, index === pageIndex && styles.activePageDot]}
          />
        ))}
      </View>
    </View>
  );
};

interface GroupDashboardProps {
  group: Group;
  currentUser: string;
  onOpenGroup: (groupId: string) => void;
}

function GroupDashboard({
  group,
  currentUser,
  onOpenGroup,
}: GroupDashboardProps) {
  const balance = group.members.find(
    (member) => member.username === currentUser
  )?.net_balance ?? 0;
  const expenses = useMemo(
    () => getGroupExpenses(group.id).filter((expense) => expense.is_settlement !== 1),
    [group]
  );
  const totalSpent = expenses.reduce((sum, expense) => sum + expense.amount, 0);
  const recentExpenses = expenses.slice(0, 3);

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{group.name}</Text>
        <Text style={styles.subtext}>
          {group.members.length} {group.members.length === 1 ? 'member' : 'members'}
        </Text>

        <View style={styles.summaryRow}>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>Group spending</Text>
            <Text style={[styles.summaryValue, { color: DARK }]}>
              {currency(totalSpent)}
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryBox}>
            <Text style={styles.summaryLabel}>{balance === 0 ? 'Your net balance' : balance < 0 ? 'You owe' : 'You are owed'}</Text>
            <Text style={[styles.summaryValue, balance < 0 ? styles.debtAmount : styles.creditAmount]}>
              {currency(Math.abs(balance))}
            </Text>
          </View>
        </View>

        <Pressable style={styles.addButton} onPress={() => onOpenGroup(group.id)}>
          <Feather name="users" size={18} color="#FFFFFF" />
          <Text style={styles.addText}>Open group</Text>
        </Pressable>
      </View>

      <View style={[styles.between, styles.groupSection]}>
        <Text style={styles.sectionTitle}>Recent group expenses</Text>
      </View>
      <ScrollView style={styles.dashboardList} nestedScrollEnabled>
        {recentExpenses.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No group expenses yet.</Text>
          </View>
        ) : (
          recentExpenses.map((expense) => (
            <View key={expense.id} style={styles.quickGroupRow}>
              <View style={styles.groupBadge}>
                <Feather name="file-text" size={18} color={BLUE} />
              </View>
              <View style={styles.groupExpenseDetails}>
                <Text style={styles.quickGroupName}>{expense.title}</Text>
                <Text style={styles.subtext}>
                  {expense.date} · {expense.split_pending === 1 ? (
                    <Text style={styles.debtAmount}>Split pending</Text>
                  ) : (
                    `Paid by ${expense.paid_by === currentUser ? 'you' : expense.paid_by}`
                  )}
                </Text>
              </View>
              <Text style={styles.quickGroupBalance}>{currency(expense.amount)}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20 },
  pager: { flex: 1 },
  dashboardList: { flex: 1 },
  pageDots: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  pageDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#CBD5E1' },
  activePageDot: { backgroundColor: BLUE },
  groupSection: { marginTop: 24, marginBottom: 12 },
  groupExpenseDetails: { flex: 1 },
  debtAmount: { color: '#D95353' },
  creditAmount: { color: '#338760' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    marginBottom: 25,
  },
  brand: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  logoImage: { width: 48, height: 48, marginRight: 8 },
  brandText: {
    fontSize: 21,
    fontWeight: '800',
    color: DARK,
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
    paddingRight: 4,
  },
  card: {
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: '#E9EDF5',
    shadowColor: '#152D55',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
  },
  summaryBox: {
    flex: 1,
    alignItems: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 36,
    backgroundColor: '#E9EDF5',
  },
  summaryLabel: {
    fontSize: 13,
    color: GRAY,
    fontWeight: '600',
    marginBottom: 4,
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: '800',
  },
  quickGroupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E9EDF5',
    marginBottom: 10,
    gap: 12,
  },
  groupRowLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  reorderActions: { flexDirection: 'row', gap: 4 },
  reorderButton: { padding: 6 },
  groupBadge: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#E8F0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickGroupName: {
    fontSize: 15,
    fontWeight: '700',
    color: DARK,
  },
  quickGroupBalance: {
    fontSize: 15,
    fontWeight: '800',
    color: GRAY,
  },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: DARK },
  subtext: { color: GRAY, fontSize: 13, marginTop: 2 },
  empty: { alignItems: 'center', paddingVertical: 45 },
  emptyText: {
    color: GRAY,
    textAlign: 'center',
    fontSize: 14,
    marginTop: 12,
    marginBottom: 15,
  },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 16 },
  scanButton: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BLUE,
    paddingVertical: 16,
    borderRadius: 12,
  },
  scanText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  actionButton: { flex: 1 },
  addButton: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: BLUE,
    paddingVertical: 15,
    borderRadius: 12,
  },
  addText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  link: { color: BLUE, fontSize: 15, fontWeight: '600' },
});
