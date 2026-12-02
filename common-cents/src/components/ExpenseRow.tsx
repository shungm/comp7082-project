import React from 'react';
import { View, Text, StyleSheet, Pressable, Alert } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { Expense, Category } from '../types/expense';
import { BLUE, DARK, GRAY, currency } from '../constants/theme';
import {ReceiptIcon} from './ReceiptIcon';

interface ExpenseRowProps {
  expense: Expense;
  groupName?: string;
  onEdit?: (expense: Expense) => void;
  onDelete?: (id: string) => void;
}

export const ExpenseRow: React.FC<ExpenseRowProps> = ({
  expense,
  groupName,
  onEdit,
  onDelete,
}) => {
  const isReceivedPayment = (expense.personal_amount ?? 0) < 0;
  const icons: Record<Category, React.ComponentProps<typeof Feather>['name']> = {
    Food: 'coffee',
    Groceries: 'shopping-cart',
    Transport: 'truck',
    Entertainment: 'film',
    Utilities: 'zap',
    Other: 'credit-card',
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete Expense',
      'Are you sure you want to delete this expense?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => onDelete?.(expense.id),
        },
      ]
    );
  };

  return (
    <View style={styles.expenseRow}>
      <ReceiptIcon
        iconName={icons[expense.category]}
        receiptUri={expense.receipt_uri}
        />

      <View style={{ flex: 1 }}>
        <Text style={styles.expenseName}>{expense.title}</Text>
        <Text style={styles.subtext} numberOfLines={1}>
          {expense.date}{groupName ? ` · ${groupName}` : ''}
          {expense.is_settlement === 1 && (isReceivedPayment ? ' · Settlement received' : ' · Settlement paid')}
        </Text>
        {groupName && expense.split_pending === 1 && (
          <Text style={[styles.subtext, { color: '#D95353' }]}>Split pending</Text>
        )}
      </View>

      <View style={styles.rightAction}>
        <Text style={[styles.expenseAmount, isReceivedPayment && styles.receivedAmount]}>
          {isReceivedPayment ? `+${currency(expense.amount)}` : currency(expense.amount)}
        </Text>
        {onEdit && expense.is_settlement !== 1 && (
          <Pressable
            onPress={() => onEdit(expense)}
            style={styles.editButton}
          >
            <Feather name="edit-2" size={16} color={BLUE} />
          </Pressable>
        )}
        {onDelete && (
          <Pressable onPress={handleDelete} style={styles.deleteButton}>
            <Feather name="trash-2" size={17} color="#D95353" />
          </Pressable>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  receivedAmount: { color: '#338760' },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: 12,
  },
  expenseIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#E8F0FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expenseName: { fontSize: 15, fontWeight: '600', color: DARK },
  expenseAmount: { fontSize: 15, fontWeight: '700', color: DARK },
  subtext: { color: GRAY, fontSize: 13, marginTop: 4 },
  rightAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editButton: {
    padding: 6,
    backgroundColor: '#E8F0FF',
    borderRadius: 8,
  },
  deleteButton: {
    padding: 6,
    backgroundColor: '#FFF0F0',
    borderRadius: 8,
  },
});
