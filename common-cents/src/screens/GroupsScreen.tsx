import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Group, GroupExpenseItem, DebtSummary, Category } from '../types/expense';
import { BLUE, DARK, GRAY, currency } from '../constants/theme';
import {
  createGroup,
  checkUserExists,
  addMemberToGroup,
  removeMemberFromGroup,
  getGroupExpenses,
  getHiddenBalanceExpenses,
  hideBalanceExpense,
  restoreHiddenBalanceExpense,
  settleUpInGroup,
  deleteExpenseFromDB,
} from '../db/database';
import { ParsedReceipt } from '../components/receiptParser';
import { useReceiptScanner } from '../components/useReceiptScanner';
import { ReceiptIcon } from '../components/ReceiptIcon';
import { allocateSettlement, getSettlementBalances, readSettlementPaths } from '../utils/groupSettlement';

const toCents = (amount: number) => Math.round(amount * 100);

function getExpenseBalances(expenses: GroupExpenseItem[], currentUser: string, otherUser: string) {
  const paidByExpense = new Map<string, number>();

  for (const expense of expenses) {
    if (expense.is_settlement === 1 && expense.settles_expense_id) {
      const id = expense.settles_expense_id;
      const original = expenses.find((item) => item.id === id);
      if (!original || !expense.splits.some((split) => split.username === original.paid_by)) {
        continue;
      }
      if (
        (original.paid_by === currentUser && expense.paid_by === otherUser) ||
        (original.paid_by === otherUser && expense.paid_by === currentUser)
      ) {
        paidByExpense.set(id, (paidByExpense.get(id) ?? 0) + toCents(expense.amount));
      }
    }
  }

  // Group expenses are loaded newest first.
  return expenses.flatMap((expense) => {
    if (expense.is_settlement === 1 || expense.split_pending === 1) return [];

    const paidByYou = expense.paid_by === currentUser;
    if (!paidByYou && expense.paid_by !== otherUser) return [];

    const participant = paidByYou ? otherUser : currentUser;
    const split = expense.splits.find((item) => item.username === participant);
    if (!split) return [];

    const paidCents = paidByExpense.get(expense.id) ?? 0;
    const shareCents = Math.max(0, toCents(split.owed_amount) - paidCents);
    return [{ expense, paidByYou, shareCents }];
  });
}

interface GroupsScreenProps {
  currentUser: string;
  userGroups: Group[];
  selectedGroupId: string | null;
  onSelectGroup: (groupId: string | null) => void;
  onMoveGroup: (groupId: string, offset: -1 | 1) => void;
  onRefreshGroups: () => void;
  onAddExpense: (groupId: string) => void;
  onEditExpense: (expense: GroupExpenseItem) => void;
  onReceiptScanned: (data: ParsedReceipt, groupId: string) => void;
}

export const GroupsScreen: React.FC<GroupsScreenProps> = ({
  currentUser,
  userGroups,
  selectedGroupId,
  onSelectGroup,
  onMoveGroup,
  onRefreshGroups,
  onReceiptScanned,
  onAddExpense,
  onEditExpense,
}) => {
  const [showCreate, setShowCreate] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [isReorderingGroups, setIsReorderingGroups] = useState(false);

  const [groupExpenses, setGroupExpenses] = useState<GroupExpenseItem[]>([]);
  const [hiddenExpenses, setHiddenExpenses] = useState<ReturnType<typeof getHiddenBalanceExpenses>>([]);
  const [showMembersPanel, setShowMembersPanel] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');

  // Settle Up modal/panel state
  const [settleTarget, setSettleTarget] = useState<DebtSummary | null>(null);
  const [balanceMode, setBalanceMode] = useState<'direct' | 'simplified' | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [expandedBalance, setExpandedBalance] = useState<string | null>(null);
  const [showBalanceHistory, setShowBalanceHistory] = useState(false);

  const { scanReceipt, isScanning } = useReceiptScanner((data) => {
    if (selectedGroupId) onReceiptScanned(data, selectedGroupId);
  }, currentUser);

  const selectedGroup =
    userGroups.find((g) => g.id === selectedGroupId) || null;

  const loadSelectedGroupExpenses = () => {
    if (selectedGroupId) {
      const list = getGroupExpenses(selectedGroupId);
      setGroupExpenses(list);
    }
  };

  useEffect(() => {
    if (selectedGroupId) {
      loadSelectedGroupExpenses();
      setHiddenExpenses(getHiddenBalanceExpenses(currentUser, selectedGroupId));
    } else {
      setGroupExpenses([]);
      setHiddenExpenses([]);
      setShowMembersPanel(false);
      setSettleTarget(null);
    }
  }, [currentUser, selectedGroupId, userGroups]);

  useEffect(() => {
    setBalanceMode(null);
    setSettleTarget(null);
  }, [selectedGroupId]);

  const updateHiddenExpenses = (otherUsername: string, expenseId: string, restore: boolean) => {
    if (!selectedGroupId) return;

    try {
      if (restore) {
        restoreHiddenBalanceExpense(currentUser, selectedGroupId, otherUsername, expenseId);
      } else {
        hideBalanceExpense(currentUser, selectedGroupId, otherUsername, expenseId);
      }
      setHiddenExpenses(getHiddenBalanceExpenses(currentUser, selectedGroupId));
    } catch (error) {
      console.error('Could not update hidden expenses:', error);
      Alert.alert('Could not update the list', 'Please try again.');
    }
  };

  const handleCreateGroup = () => {
    if (!newGroupName.trim()) return;
    const success = createGroup(newGroupName.trim(), currentUser);
    if (success) {
      setNewGroupName('');
      setShowCreate(false);
      onRefreshGroups();
      Alert.alert('Success', 'Group created successfully!');
    }
  };

  const handleAddMember = (groupId: string) => {
    const username = newMemberName.trim().toLowerCase();
    if (!username) return;

    const exists = checkUserExists(username);
    if (!exists) {
      Alert.alert('Error', `User "${username}" not found.`);
      return;
    }

    const added = addMemberToGroup(groupId, username);
    if (added) {
      setNewMemberName('');
      onRefreshGroups();
      Alert.alert('Success', `${username} has been added to the group!`);
    } else {
      Alert.alert('Notice', `${username} is already in this group.`);
    }
  };

  const handleRemoveMember = (groupId: string, username: string) => {
    const isSelf = username === currentUser;
    const message = isSelf
      ? 'Are you sure you want to leave this group?'
      : `Are you sure you want to remove ${username} from this group?`;

    Alert.alert(isSelf ? 'Leave Group' : 'Remove Member', message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: isSelf ? 'Leave' : 'Remove',
        style: 'destructive',
        onPress: () => {
          removeMemberFromGroup(groupId, username);
          if (isSelf) {
            onSelectGroup(null);
          }
          onRefreshGroups();
        },
      },
    ]);
  };

  const hasSimplifiedPayment = groupExpenses.some((expense) => expense.is_simplified_settlement === 1);
  const showSimplified = (balanceMode ?? (hasSimplifiedPayment ? 'simplified' : 'direct')) === 'simplified';

  const openSettlePanel = (debt: DebtSummary) => {
    setSettleTarget(debt);
    setSettleAmount(debt.amount.toFixed(2));
  };

  const handleConfirmSettle = () => {
    if (!selectedGroup || !settleTarget) return;
    const value = settleAmount.trim();
    const amount = Number(value);
    if (!/^\d+(\.\d{1,2})?$/.test(value) || !Number.isFinite(amount) || amount <= 0) {
      Alert.alert('Invalid Amount', 'Enter a positive amount with up to two decimal places.');
      return;
    }

    try {
      const expenses = getGroupExpenses(selectedGroup.id);
      const balances = getSettlementBalances(expenses, selectedGroup);
      const matchesTarget = (item: DebtSummary) =>
        item.from === settleTarget.from && item.to === settleTarget.to;
      const route = showSimplified ? balances.simplified.find(matchesTarget) : undefined;
      const debt = showSimplified ? route : balances.direct.find(matchesTarget);
      const limit = toCents(debt?.amount ?? 0);

      if (toCents(amount) > limit) {
        Alert.alert('Amount exceeds balance', `The remaining amount is ${currency(limit / 100)}.`);
        return;
      }

      settleUpInGroup(
        selectedGroup.id,
        settleTarget.from,
        settleTarget.to,
        toCents(amount) / 100,
        undefined,
        showSimplified,
        route ? allocateSettlement(route.paths, toCents(amount)) : undefined
      );
    } catch (error) {
      console.error('Failed to save settlement:', error);
      Alert.alert('Could not save payment', 'Please try again.');
      return;
    }

    setSettleTarget(null);
    setSettleAmount('');
    onRefreshGroups();
    loadSelectedGroupExpenses();
    Alert.alert('Settled Up', 'Payment recorded!');
  };

  const handleDeleteGroupExpense = (expenseId: string) => {
    Alert.alert(
      'Delete Expense',
      'Remove this group expense and recalculate balances?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            deleteExpenseFromDB(expenseId);
            onRefreshGroups();
            loadSelectedGroupExpenses();
          },
        },
      ]
    );
  };

  const categoryIcons: Record<
    Category,
    React.ComponentProps<typeof Feather>['name']
  > = {
    Food: 'coffee',
    Groceries: 'shopping-cart',
    Transport: 'truck',
    Entertainment: 'film',
    Utilities: 'zap',
    Other: 'credit-card',
  };

  // --- VIEW B: GROUP DETAIL VIEW ---
  if (selectedGroup) {
    const balances = getSettlementBalances(groupExpenses, selectedGroup);
    const myDebts = (showSimplified ? balances.simplified : balances.direct)
      .filter((debt) => debt.from === currentUser || debt.to === currentUser)
      .sort((a, b) => b.amount - a.amount || a.from.localeCompare(b.from));

    return (
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={styles.content}
          contentContainerStyle={{ paddingBottom: 40 }}
        >
          {/* Detail Header */}
          <View style={styles.detailHeader}>
            <Pressable
              style={styles.backIconBtn}
              onPress={() => onSelectGroup(null)}
            >
              <Feather name="arrow-left" size={22} color={DARK} />
            </Pressable>
            <Text style={styles.detailTitle} numberOfLines={1}>
              {selectedGroup.name}
            </Text>
            <Pressable
              style={[
                styles.expandIcon,
                showMembersPanel && { backgroundColor: '#E8F0FF' },
              ]}
              onPress={() => setShowMembersPanel(!showMembersPanel)}
            >
              <Feather name="settings" size={20} color={BLUE} />
            </Pressable>
          </View>

          {/* Collapsible Member Management Drawer */}
          {showMembersPanel && (
            <View style={styles.actionCard}>
              <Text style={styles.label}>
                Members ({selectedGroup.members.length})
              </Text>
              <View style={styles.membersList}>
                {selectedGroup.members.map((member) => (
                  <View key={member.username} style={styles.memberRow}>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                      }}
                    >
                      <Feather name="user" size={16} color={DARK} />
                      <Text style={styles.memberName}>
                        {member.username}{' '}
                        {member.username === currentUser ? '(You)' : ''}
                      </Text>
                    </View>
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                      }}
                    >
                      <Text
                        style={[
                          styles.memberSpent,
                          member.net_balance < 0 && { color: '#D95353' },
                          member.net_balance > 0 && { color: '#338760' },
                        ]}
                      >
                        {member.net_balance > 0
                          ? `+${currency(member.net_balance)}`
                          : member.net_balance < 0
                          ? `-${currency(Math.abs(member.net_balance))}`
                          : '$0.00'}
                      </Text>
                      <Pressable
                        onPress={() =>
                          handleRemoveMember(selectedGroup.id, member.username)
                        }
                        style={{ padding: 4 }}
                      >
                        <Feather name="x-circle" size={18} color="#D95353" />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>

              <Text style={[styles.label, { marginTop: 14 }]}>
                Add Member (Username)
              </Text>
              <View style={styles.addMemberRow}>
                <TextInput
                  style={[styles.input, { flex: 1, marginBottom: 0 }]}
                  placeholder="e.g. stan"
                  placeholderTextColor="#9BA8BC"
                  autoCapitalize="none"
                  value={newMemberName}
                  onChangeText={setNewMemberName}
                />
                <Pressable
                  style={styles.addButton}
                  onPress={() => handleAddMember(selectedGroup.id)}
                >
                  <Text style={styles.addButtonText}>Add</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Balances & Settle Up Card */}
          <View style={styles.balanceCard}>
            <Text style={styles.cardSectionLabel}>Balances</Text>
            <View style={styles.balanceViewTabs}>
              {(['direct', 'simplified'] as const).map((mode) => {
                const selected = showSimplified === (mode === 'simplified');
                return (
                  <Pressable
                    key={mode}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    style={[styles.balanceViewTab, selected && styles.balanceViewTabSelected]}
                    onPress={() => {
                      setBalanceMode(mode);
                      setExpandedBalance(null);
                      setSettleTarget(null);
                    }}
                  >
                    <Text style={[styles.balanceViewLabel, selected && styles.balanceViewLabelSelected]}>
                      {mode === 'direct' ? 'Direct balances' : 'Simplified Settle Up'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {showSimplified && (
              <Text style={styles.expenseBalanceNote}>
                Tap a payment to see which direct balances it clears.
              </Text>
            )}
            {myDebts.length === 0 ? (
              <View style={styles.settledRow}>
                <Feather name="check-circle" size={18} color="#338760" />
                <Text style={styles.settledText}>
                  {showSimplified ? 'No simplified payments for you.' : 'You have no direct balances in this group.'}
                </Text>
              </View>
            ) : (
              myDebts.map((debt) => {
                const isOutgoing = debt.from === currentUser;
                const otherUser = isOutgoing ? debt.to : debt.from;
                const balanceKey = JSON.stringify([selectedGroup.id, debt.from, debt.to]);
                const isExpanded = expandedBalance === balanceKey;
                const paths = showSimplified
                  ? balances.simplified.find((item) => item.from === debt.from && item.to === debt.to)?.paths ?? []
                  : [];
                const isSettlingRow =
                  settleTarget?.from === debt.from && settleTarget.to === debt.to;
                const expenseBalances = isExpanded && !showSimplified ? getExpenseBalances(groupExpenses, currentUser, otherUser) : [];
                const hiddenIds = new Set(
                  hiddenExpenses
                    .filter((item) => item.other_username === otherUser)
                    .map((item) => item.expense_id)
                );
                const visibleExpenses = expenseBalances.filter(({ expense }) => !hiddenIds.has(expense.id));
                const historyExpenses = expenseBalances.filter(({ expense }) => hiddenIds.has(expense.id));
                const displayedExpenses = showBalanceHistory ? historyExpenses : visibleExpenses;
                const includesOtherPayments =
                  expenseBalances.reduce((sum, item) => sum + (item.paidByYou ? item.shareCents : -item.shareCents), 0) !== toCents(isOutgoing ? -debt.amount : debt.amount);

                return (
                  <View key={balanceKey}>
                    <View style={styles.debtRow}>
                      <Pressable
                        style={styles.balanceLink}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: isExpanded }}
                        accessibilityHint={showSimplified ? 'Shows which direct balances this payment clears' : 'Shows the expenses for this balance'}
                        onPress={() => {
                          setExpandedBalance(isExpanded ? null : balanceKey);
                          setShowBalanceHistory(false);
                        }}
                      >
                        <Text style={styles.debtText}>
                          <Text style={{ fontWeight: '800' }}>{isOutgoing ? 'You' : otherUser}</Text>
                          {isOutgoing ? ` owe ${otherUser}` : ' owes you'}
                        </Text>
                        <Text style={[styles.debtAmount, isOutgoing ? styles.outgoingShare : styles.incomingShare]}>
                          {currency(debt.amount)}
                        </Text>
                      </Pressable>
                      <Pressable style={styles.settleSmallBtn} onPress={() => openSettlePanel(debt)}>
                        <Text style={styles.settleSmallBtnText}>Settle Up</Text>
                      </Pressable>
                    </View>

                    {isExpanded && showSimplified && (
                      <View style={styles.expenseBalances}>
                        {paths.map(({ users, cents }) => (
                          <View key={JSON.stringify(users)} style={styles.expenseBalanceRow}>
                            <Text style={[styles.expenseBalanceTitle, styles.balanceLink]}>
                              {users.join(' → ')}
                            </Text>
                            <Text style={styles.expenseShare}>{currency(cents / 100)}</Text>
                          </View>
                        ))}
                      </View>
                    )}

                    {isExpanded && !showSimplified && (
                      <View style={styles.expenseBalances}>
                        <View style={styles.balanceViewTabs}>
                          {(['Details', 'History'] as const).map((label) => {
                            const isHistory = label === 'History';
                            const selected = showBalanceHistory === isHistory;

                            return (
                              <Pressable
                                key={label}
                                accessibilityRole="tab"
                                accessibilityState={{ selected }}
                                style={[styles.balanceViewTab, selected && styles.balanceViewTabSelected]}
                                onPress={() => setShowBalanceHistory(isHistory)}
                              >
                                <Text style={[styles.balanceViewLabel, selected && styles.balanceViewLabelSelected]}>
                                  {isHistory && historyExpenses.length > 0 ? `History (${historyExpenses.length})` : label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                        {displayedExpenses.length === 0 && (
                          <Text style={styles.expenseBalanceNote}>
                            {showBalanceHistory ? 'No hidden expenses yet.' : 'No expenses to show here.'}
                          </Text>
                        )}
                        {displayedExpenses.map(({ expense, paidByYou, shareCents }) => (
                          <View key={expense.id} style={styles.expenseBalanceRow}>
                            <View style={styles.balanceLink}>
                              <Text style={styles.expenseBalanceTitle}>{expense.title}</Text>
                              <Text style={styles.expenseBalanceNote}>
                                {currency(expense.amount)} · Paid by {paidByYou ? 'you' : expense.paid_by}
                              </Text>
                            </View>
                            <Text style={[
                              styles.expenseShare,
                              shareCents > 0 && (paidByYou ? styles.incomingShare : styles.outgoingShare),
                            ]}>
                              {shareCents > 0 ? (paidByYou ? '+' : '−') : ''}
                              {currency(shareCents / 100)}
                            </Text>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${showBalanceHistory ? 'Restore' : 'Hide'} ${expense.title}`}
                              hitSlop={8}
                              onPress={() => updateHiddenExpenses(otherUser, expense.id, showBalanceHistory)}
                            >
                              <Feather name={showBalanceHistory ? 'rotate-ccw' : 'eye-off'} size={16} color={showBalanceHistory ? BLUE : GRAY} />
                            </Pressable>
                          </View>
                        ))}
                        {!showBalanceHistory && includesOtherPayments && (
                          <Text style={styles.expenseBalanceNote}>
                            The balance above also reflects payments recorded between you and this member.
                          </Text>
                        )}
                      </View>
                    )}

                    {isSettlingRow && (
                      <View style={styles.settleBox}>
                        <Text style={styles.settleBoxTitle}>
                          Record Payment: {debt.from} → {debt.to}
                        </Text>
                        <View style={styles.settleInputRow}>
                          <Text style={styles.currencyPrefix}>$</Text>
                          <TextInput
                            style={styles.settleInput}
                            keyboardType="decimal-pad"
                            value={settleAmount}
                            onChangeText={setSettleAmount}
                          />
                          <Pressable
                            style={styles.confirmSettleBtn}
                            onPress={handleConfirmSettle}
                          >
                            <Text style={styles.confirmSettleText}>Confirm</Text>
                          </Pressable>
                          <Pressable
                            style={styles.cancelSettleBtn}
                            onPress={() => setSettleTarget(null)}
                          >
                            <Feather name="x" size={18} color={GRAY} />
                          </Pressable>
                        </View>
                      </View>
                    )}
                  </View>
                );
              })
            )}

          </View>

          {/* Group Expenses List */}
          <View style={styles.expensesHeader}>
            <Text style={styles.sectionTitle}>Group Expenses</Text>

            <View style={styles.expenseActions}>
              <Pressable onPress={() => onAddExpense(selectedGroup.id)}>
                <Text style={styles.addLink}>+ Add Expense</Text>
              </Pressable>

              <Pressable
                style={[styles.scanLink, isScanning && { opacity: 0.6 }]}
                onPress={scanReceipt}
                disabled={isScanning}
              >
                {isScanning ? (
                  <ActivityIndicator size="small" color={BLUE} />
                ) : (
                  <>
                    <Feather name="camera" size={14} color={BLUE} />
                    <Text style={styles.addLink}>Scan Receipt</Text>
                  </>
                )}
              </Pressable>
            </View>
          </View>

          {groupExpenses.length === 0 ? (
            <View style={styles.empty}>
              <Feather name="file-text" size={28} color="#9BA8BC" />
              <Text style={styles.emptyText}>
                No expenses in this group yet.
              </Text>
            </View>
          ) : (
            groupExpenses.map((exp) => {
              const isSettlement = exp.is_settlement === 1;
              const userSplit = exp.splits.find(
                (s) => s.username === currentUser
              );
              const userOwed = userSplit ? userSplit.owed_amount : 0;
              const isPayer = exp.paid_by === currentUser;

              let statusLabel = 'not involved';
              let statusColor = GRAY;

              if (isSettlement) {
                statusLabel = 'settlement payment';
                statusColor = '#338760';
              } else if (exp.split_pending === 1) {
                statusLabel = 'Split pending';
                statusColor = '#D95353';
              } else if (isPayer) {
                const lent = Math.max(0, exp.amount - userOwed);
                statusLabel = `you lent ${currency(lent)}`;
                statusColor = '#338760';
              } else if (userOwed > 0) {
                statusLabel = `you borrowed ${currency(userOwed)}`;
                statusColor = '#D95353';
              }

              return (
                <View key={exp.id} style={styles.expenseCardRow}>
                  <ReceiptIcon
                    iconName={isSettlement ? 'check-circle' : categoryIcons[exp.category]}
                    receiptUri={exp.receipt_uri}
                    size={44}
                    backgroundColor={isSettlement ? '#E7F6EF' : '#E8F0FF'}
                    iconColor={isSettlement ? '#338760' : BLUE}
                  />

                  <View style={{ flex: 1 }}>
                    <Text style={styles.expenseTitle}>{exp.title}</Text>
                    <Text style={styles.expenseMeta}>
                      {exp.date} · Paid by{' '}
                      {exp.paid_by === currentUser ? 'you' : exp.paid_by}
                    </Text>
                    <Text style={[styles.expenseStatus, { color: statusColor }]}>
                      {exp.is_simplified_settlement === 1 ? 'Simplified settlement' : statusLabel}
                    </Text>
                    {readSettlementPaths(exp.settlement_paths).map(({ users, cents }) => (
                      <Text key={JSON.stringify(users)} style={styles.expenseMeta}>
                        {users.join(' → ')} · {currency(cents / 100)}
                      </Text>
                    ))}
                  </View>

                  <View style={styles.expenseRight}>
                    <Text style={styles.expenseTotal}>
                      {currency(exp.amount)}
                    </Text>
                    <View style={styles.expenseActionBtns}>
                      {!isSettlement && (
                        <Pressable
                          onPress={() => onEditExpense(exp)}
                          style={styles.editBtn}
                        >
                          <Feather name="edit-2" size={15} color={BLUE} />
                        </Pressable>
                      )}
                      <Pressable
                        onPress={() => handleDeleteGroupExpense(exp.id)}
                        style={styles.deleteBtn}
                      >
                        <Feather name="trash-2" size={15} color="#D95353" />
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // --- VIEW A: GROUPS LIST VIEW ---
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.content}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        <View style={styles.header}>
          <Text style={styles.pageTitle}>My Groups</Text>
          <Pressable
            style={styles.createButton}
            onPress={() => setShowCreate(!showCreate)}
          >
            <Feather
              name={showCreate ? 'x' : 'plus'}
              size={20}
              color="#FFFFFF"
            />
            <Text style={styles.createButtonText}>
              {showCreate ? 'Cancel' : 'Create Group'}
            </Text>
          </Pressable>
        </View>

        {showCreate && (
          <View style={styles.actionCard}>
            <Text style={styles.label}>New Group Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Vancouver Trip"
              placeholderTextColor="#9BA8BC"
              value={newGroupName}
              onChangeText={setNewGroupName}
            />
            <Pressable style={styles.saveButton} onPress={handleCreateGroup}>
              <Text style={styles.saveButtonText}>Save Group</Text>
            </Pressable>
          </View>
        )}

        {userGroups.length > 1 && (
          <Pressable
            accessibilityRole="button"
            style={styles.reorderToggle}
            onPress={() => setIsReorderingGroups((editing) => !editing)}
          >
            <Text style={styles.reorderLabel}>
              {isReorderingGroups ? 'Done' : 'Reorder'}
            </Text>
          </Pressable>
        )}

        {userGroups.length === 0 && !showCreate ? (
          <View style={styles.empty}>
            <Feather name="users" size={32} color="#9BA8BC" />
            <Text style={styles.emptyText}>
              You haven't joined any groups yet.
            </Text>
          </View>
        ) : (
          userGroups.map((group, index) => {
            const me = group.members.find((m) => m.username === currentUser);
            const myNet = me ? me.net_balance : 0;

            return (
              <View key={group.id} style={styles.groupCard}>
                <View style={styles.groupHeader}>
                  <Pressable
                    style={styles.groupCardLink}
                    accessibilityRole="button"
                    disabled={isReorderingGroups}
                    onPress={() => onSelectGroup(group.id)}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        flex: 1,
                      }}
                    >
                      <View style={styles.groupIcon}>
                        <Feather name="users" size={20} color={BLUE} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.groupName}>{group.name}</Text>
                        <Text style={styles.memberCountText}>
                          {group.members.length}{' '}
                          {group.members.length === 1 ? 'member' : 'members'}
                        </Text>
                      </View>
                    </View>

                    <View style={{ alignItems: 'flex-end', marginRight: 8 }}>
                      {myNet > 0.009 ? (
                        <>
                          <Text style={styles.owedLabel}>You are owed</Text>
                          <Text style={styles.owedAmount}>{currency(myNet)}</Text>
                        </>
                      ) : myNet < -0.009 ? (
                        <>
                          <Text style={styles.oweLabel}>You owe</Text>
                          <Text style={styles.oweAmount}>
                            {currency(Math.abs(myNet))}
                          </Text>
                        </>
                      ) : (
                        <Text style={styles.settledSmallLabel}>
                          {group.debts.length ? `Net balance ${currency(0)}` : 'Settled up'}
                        </Text>
                      )}
                    </View>

                    {!isReorderingGroups && (
                      <Feather name="chevron-right" size={20} color={GRAY} />
                    )}
                  </Pressable>
                  {isReorderingGroups ? (
                    <View style={styles.reorderActions}>
                      {([-1, 1] as const).map((offset) => {
                        const targetIndex = index + offset;
                        const disabled =
                          targetIndex < 0 || targetIndex >= userGroups.length;

                        return (
                          <Pressable
                            key={offset}
                            accessibilityRole="button"
                            accessibilityLabel={`Move ${group.name} ${offset < 0 ? 'up' : 'down'}`}
                            accessibilityState={{ disabled }}
                            disabled={disabled}
                            hitSlop={4}
                            style={styles.reorderButton}
                            onPress={() => onMoveGroup(group.id, offset)}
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
                  ) : null}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  balanceLink: { flex: 1 },
  expenseBalances: { marginTop: 8, marginBottom: 12, gap: 8 },
  expenseBalanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F5F7FB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  balanceViewTabs: { flexDirection: 'row', gap: 8 },
  balanceViewTab: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  balanceViewTabSelected: { backgroundColor: '#E8F0FF' },
  balanceViewLabel: { color: GRAY, fontSize: 13, fontWeight: '600' },
  balanceViewLabelSelected: { color: BLUE },
  expenseShare: { fontSize: 14, fontWeight: '700', color: GRAY },
  incomingShare: { color: '#338760' },
  outgoingShare: { color: '#D95353' },
  expenseBalanceTitle: { color: DARK, fontSize: 14, fontWeight: '600' },
  expenseBalanceNote: { color: GRAY, fontSize: 13, marginTop: 4 },
  container: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 27,
    marginBottom: 20,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 20,
    marginBottom: 18,
  },
  backIconBtn: {
    padding: 8,
    backgroundColor: '#F1F4F8',
    borderRadius: 10,
  },
  detailTitle: {
    flex: 1,
    fontSize: 22,
    fontWeight: '800',
    color: DARK,
    textAlign: 'center',
    marginHorizontal: 10,
  },
  pageTitle: { fontSize: 27, fontWeight: '800', color: DARK },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: BLUE,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 6,
  },
  createButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  actionCard: {
    backgroundColor: '#F1F4F8',
    padding: 18,
    borderRadius: 16,
    marginBottom: 18,
  },
  reorderToggle: { alignSelf: 'flex-end', marginBottom: 12, paddingVertical: 6 },
  reorderLabel: { color: BLUE, fontSize: 14, fontWeight: '700' },
  reorderActions: { flexDirection: 'row', gap: 4 },
  reorderButton: { padding: 6 },
  groupCardLink: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  groupCard: {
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
    marginBottom: 14,
  },
  groupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  groupIcon: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: '#E8F0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupName: { fontSize: 17, fontWeight: '700', color: DARK },
  memberCountText: { fontSize: 13, color: GRAY, marginTop: 2 },
  owedLabel: { fontSize: 11, fontWeight: '600', color: '#338760' },
  owedAmount: { fontSize: 15, fontWeight: '800', color: '#338760' },
  oweLabel: { fontSize: 11, fontWeight: '600', color: '#D95353' },
  oweAmount: { fontSize: 15, fontWeight: '800', color: '#D95353' },
  settledSmallLabel: { fontSize: 13, fontWeight: '600', color: GRAY },
  expandIcon: {
    padding: 8,
    backgroundColor: '#FAFBFE',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#DDE4EF',
  },
  balanceCard: {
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
    marginBottom: 22,
  },
  cardSectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: GRAY,
    marginBottom: 12,
  },
  settledRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  settledText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#338760',
  },
  debtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F4F8',
  },
  debtText: {
    fontSize: 15,
    color: DARK,
  },
  debtAmount: {
    fontSize: 18,
    fontWeight: '800',
    color: DARK,
    marginTop: 2,
  },
  settleSmallBtn: {
    backgroundColor: BLUE,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  settleSmallBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  settleBox: {
    marginTop: 14,
    backgroundColor: '#F5F8FF',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D6E4FF',
  },
  settleBoxTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: DARK,
    marginBottom: 10,
  },
  settleInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  currencyPrefix: {
    fontSize: 18,
    fontWeight: '700',
    color: DARK,
  },
  settleInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE4EF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 16,
    fontWeight: '700',
    color: DARK,
  },
  confirmSettleBtn: {
    backgroundColor: '#338760',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
  },
  confirmSettleText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  cancelSettleBtn: {
    padding: 8,
  },
  expensesHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  expenseActions: { alignItems: 'flex-end', gap: 10 },
  scanLink: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: DARK },
  addLink: { color: BLUE, fontSize: 14, fontWeight: '700' },
  expenseCardRow: {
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
  expenseIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#E8F0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expenseTitle: { fontSize: 15, fontWeight: '700', color: DARK },
  expenseMeta: { fontSize: 12, color: GRAY, marginTop: 2 },
  expenseStatus: { fontSize: 12, fontWeight: '700', marginTop: 3 },
  expenseRight: { alignItems: 'flex-end', gap: 6 },
  expenseTotal: { fontSize: 15, fontWeight: '800', color: DARK },
  expenseActionBtns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editBtn: {
    padding: 5,
    backgroundColor: '#E8F0FF',
    borderRadius: 7,
  },
  deleteBtn: {
    padding: 5,
    backgroundColor: '#FFF0F0',
    borderRadius: 7,
  },
  label: { fontSize: 13, fontWeight: '700', color: GRAY, marginBottom: 8 },
  membersList: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDE4EF',
    overflow: 'hidden',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F4F8',
  },
  memberName: { fontSize: 14, fontWeight: '600', color: DARK },
  memberSpent: { fontSize: 14, fontWeight: '700', color: BLUE },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DDE4EF',
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: DARK,
    marginBottom: 14,
  },
  addMemberRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  saveButton: {
    backgroundColor: DARK,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveButtonText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  addButton: {
    backgroundColor: BLUE,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  empty: { alignItems: 'center', marginTop: 40 },
  emptyText: { color: GRAY, fontSize: 14, marginTop: 10 },
});
