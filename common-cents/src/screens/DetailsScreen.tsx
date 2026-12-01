import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { CATEGORIES, type Expense, type Group } from '../types/expense';
import { BudgetCard } from '../components/BudgetCard';
import { ExpenseRow } from '../components/ExpenseRow';
import { BLUE, DARK, GRAY } from '../constants/theme';

interface DetailsScreenProps {
  screen: 'expenses' | 'budget';
  expenses: Expense[];
  userGroups: Group[];
  onAdd: () => void;
  budget: number;
  onSaveBudget: (value: number) => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (id: string) => void;
}

export const DetailsScreen: React.FC<DetailsScreenProps> = ({
  screen,
  expenses,
  userGroups,
  onAdd,
  budget,
  onSaveBudget,
  onEditExpense,
  onDeleteExpense,
}) => {
  const total = expenses.reduce((sum, e) => sum + (e.personal_amount ?? e.amount), 0);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedScope, setSelectedScope] = useState('all');

  const showGroupFilters = screen === 'expenses';
  const groupNameById = new Map(userGroups.map((group) => [group.id, group.name]));
  const scopeOptions = [
    { id: 'all', label: 'All expenses' },
    { id: 'personal', label: 'Personal' },
    { id: 'groups', label: 'All groups' },
    ...userGroups.map((group) => ({ id: `group:${group.id}`, label: group.name })),
  ];
  const activeScope = scopeOptions.some(({ id }) => id === selectedScope)
    ? selectedScope
    : 'all';
  const categoryOptions = [
    { id: 'All', label: 'All categories' },
    ...CATEGORIES.map((category) => ({ id: category, label: category })),
  ];
  const query = searchQuery.trim().toLowerCase();

  const filteredExpenses = expenses.filter((expense) => {
    const groupName = expense.group_id ? groupNameById.get(expense.group_id) : undefined;
    const matchesSearch =
      expense.title.toLowerCase().includes(query) ||
      (showGroupFilters && !!groupName?.toLowerCase().includes(query));
    const matchesCategory = selectedCategory === 'All' || expense.category === selectedCategory;
    const isPersonal = expense.personal_amount !== undefined || expense.group_id === null;
    const isGroupExpense = expense.group_id !== null && expense.is_settlement !== 1;
    const matchesScope =
      !showGroupFilters ||
      activeScope === 'all' ||
      (activeScope === 'personal' && isPersonal) ||
      (isGroupExpense && (activeScope === 'groups' || activeScope === `group:${expense.group_id}`));

    return matchesSearch && matchesCategory && matchesScope;
  });

  return (
    <ScrollView style={styles.content}>
      <Text style={styles.pageTitle}>
        {screen === 'expenses' ? 'Expenses' : 'Personal Budget'}
      </Text>

      {screen === 'budget' && (
        <View style={{ marginTop: 20 }}>
          <BudgetCard
            total={total}
            budget={budget}
            onSaveBudget={onSaveBudget}
          />
        </View>
      )}

      <View style={[styles.between, { marginTop: 24 }]}>
        <Text style={styles.sectionTitle}>All Expenses</Text>
        <Pressable onPress={onAdd}>
          <Text style={styles.link}>+ Add</Text>
        </Pressable>
      </View>

      {/* Search Input */}
      <TextInput
        style={styles.searchInput}
        placeholder={showGroupFilters ? "Search expenses or groups..." : "Search expenses..."}
        placeholderTextColor="#9BA8BC"
        value={searchQuery}
        onChangeText={setSearchQuery}
        autoCapitalize="none"
      />

      {showGroupFilters && (
        <ExpenseFilters
          options={scopeOptions}
          selected={activeScope}
          onSelect={setSelectedScope}
        />
      )}
      <ExpenseFilters
        options={categoryOptions}
        selected={selectedCategory}
        onSelect={setSelectedCategory}
      />

      {filteredExpenses.length === 0 ? (
        <Text style={styles.emptyText}>
          {expenses.length === 0
            ? 'No expenses yet.'
            : 'No matching expenses found.'}
        </Text>
      ) : (
        filteredExpenses.map((e) => (
          <ExpenseRow
            key={e.id}
            expense={e}
            groupName={e.group_id ? groupNameById.get(e.group_id) : undefined}
            onEdit={e.group_id && !groupNameById.has(e.group_id) ? undefined : onEditExpense}
            onDelete={onDeleteExpense}
          />
        ))
      )}
    </ScrollView>
  );
};

interface ExpenseFiltersProps {
  options: { id: string; label: string }[];
  selected: string;
  onSelect: (id: string) => void;
}

function ExpenseFilters({ options, selected, onSelect }: ExpenseFiltersProps) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterContainer}>
      {options.map(({ id, label }) => {
        const isSelected = selected === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelect(id)}
            style={[styles.filterButton, isSelected && styles.filterSelected]}
          >
            <Text style={[styles.filterText, isSelected && styles.filterTextSelected]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, paddingHorizontal: 20 },
  pageTitle: { fontSize: 27, fontWeight: '800', color: DARK, marginTop: 27 },
  sectionTitle: { fontSize: 19, fontWeight: '800', color: DARK },
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  emptyText: {
    color: GRAY,
    textAlign: 'center',
    fontSize: 14,
    marginTop: 12,
    marginBottom: 15,
  },
  link: { color: BLUE, fontSize: 15, fontWeight: '600' },
  searchInput: {
    borderWidth: 1,
    borderColor: '#DDE4EF',
    backgroundColor: '#FAFBFE',
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: DARK,
    marginTop: 18,
  },
  filterContainer: {
    marginTop: 14,
    marginBottom: 8,
    flexGrow: 0,
  },
  filterButton: {
    backgroundColor: '#EEF2F8',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginRight: 8,
  },
  filterSelected: {
    backgroundColor: BLUE,
  },
  filterText: {
    color: GRAY,
    fontSize: 13,
    fontWeight: '600',
  },
  filterTextSelected: {
    color: '#FFFFFF',
  },
});
