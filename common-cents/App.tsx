import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import {
  Screen,
  Expense,
  GroupExpenseItem,
  Group,
} from './src/types/expense';
import { BottomNavbar } from './src/components/BottomNavbar';
import { HomeScreen } from './src/screens/HomeScreen';
import { AddExpenseScreen } from './src/screens/AddExpenseScreen';
import { DetailsScreen } from './src/screens/DetailsScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { GroupsScreen } from './src/screens/GroupsScreen';
import { MONTHLY_BUDGET } from './src/constants/theme';
import { ParsedReceipt } from './src/components/receiptParser';

import {
  initDatabase,
  getExpensesForUser,
  addExpenseToDB,
  updateExpenseInDB,
  addGroupExpenseWithSplits,
  updateGroupExpenseWithSplits,
  deleteExpenseFromDB,
  getUserGroups,
  saveMerchantCategory,
} from './src/db/database';

function MainApp() {
  const [screen, setScreen] = useState<Screen>('home');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [monthlyBudget, setMonthlyBudget] = useState(MONTHLY_BUDGET);
  const [isDbReady, setIsDbReady] = useState(false);

  const [currentUser, setCurrentUser] = useState<string | null>(null);
  const [userGroups, setUserGroups] = useState<Group[]>([]);
  const [receiptPrefill, setReceiptPrefill] = useState<ParsedReceipt | null>(null);
  const [preselectedGroupId, setPreselectedGroupId] = useState<string | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [editingExpense, setEditingExpense] = useState<
    Expense | GroupExpenseItem | null
  >(null);

  useEffect(() => {
    try {
      initDatabase();
      if (currentUser) {
        const loadedExpenses = getExpensesForUser(currentUser);
        setExpenses(loadedExpenses);
        const groups = getUserGroups(currentUser);
        setUserGroups(groups);
      }
      setIsDbReady(true);
    } catch (error) {
      console.error('Database initialization failed:', error);
    }
  }, [currentUser]);

  // Clear temporary form states when leaving 'add' screen
  useEffect(() => {
    if (screen !== 'add') {
      setReceiptPrefill(null);
      setPreselectedGroupId(null);
      setEditingExpense(null);
    }
  }, [screen]);

  const refreshData = () => {
    if (currentUser) {
      const loadedExpenses = getExpensesForUser(currentUser);
      setExpenses(loadedExpenses);
      const groups = getUserGroups(currentUser);
      setUserGroups(groups);
    }
  };

  const handleReceiptScanned = (data: ParsedReceipt) => {
    setEditingExpense(null);
    setReceiptPrefill(data);
    setScreen('add');
  };

  const handleAddGroupExpense = (groupId: string) => {
    setEditingExpense(null);
    setPreselectedGroupId(groupId);
    setScreen('add');
  };

  const handleGroupReceiptScanned = (data: ParsedReceipt, groupId: string) => {
    setEditingExpense(null);
    setReceiptPrefill(data);
    setPreselectedGroupId(groupId);
    setScreen('add');
  };

  const handleStartEditExpense = (expense: Expense | GroupExpenseItem) => {
    setReceiptPrefill(null);
    setPreselectedGroupId(expense.group_id);
    setEditingExpense(expense);
    setScreen('add');
  };

  const saveExpense = (
    data: Omit<Expense, 'id' | 'owner_username'>,
    splits?: { username: string; owed_amount: number }[]
  ) => {
    if (!currentUser) return;

    const targetExpense: Expense = {
      ...data,
      id: editingExpense ? editingExpense.id : `${Date.now()}-${Math.random()}`,
      owner_username: editingExpense
        ? editingExpense.owner_username
        : currentUser,
    };

    try {
      if (targetExpense.group_id && splits) {
        if (editingExpense) {
          updateGroupExpenseWithSplits(targetExpense, splits);
        } else {
          addGroupExpenseWithSplits(targetExpense, splits);
        }
        setActiveGroupId(targetExpense.group_id);
      } else {
        if (editingExpense) {
          updateExpenseInDB(targetExpense);
        } else {
          addExpenseToDB(targetExpense);
        }
      }

      if (receiptPrefill && !editingExpense) {
        saveMerchantCategory(currentUser, data.title, data.category);
      }

      refreshData();
      setReceiptPrefill(null);
      setEditingExpense(null);
      setScreen(targetExpense.group_id && splits ? 'groups' : 'home');
    } catch (error) {
      console.error('Failed to save expense:', error);
    }
  };

  const removeExpense = (id: string) => {
    try {
      deleteExpenseFromDB(id);
      refreshData();
    } catch (error) {
      console.error('Failed to delete expense:', error);
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setUserGroups([]);
    setExpenses([]);
    setReceiptPrefill(null);
    setEditingExpense(null);
    setActiveGroupId(null);
    setScreen('home');
  };

  if (!isDbReady) {
    return (
      <View
        style={[
          styles.container,
          { justifyContent: 'center', alignItems: 'center' },
        ]}
      >
        <Text>Loading CommonCents...</Text>
      </View>
    );
  }

  if (!currentUser) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style="dark" />
        <LoginScreen onLoginSuccess={(username) => setCurrentUser(username)} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <StatusBar style="dark" />

      {screen === 'home' && (
        <HomeScreen
          expenses={expenses}
          currentUser={currentUser}
          userGroups={userGroups}
          onNavigate={setScreen}
          budget={monthlyBudget}
          onSaveBudget={setMonthlyBudget}
          onEditExpense={handleStartEditExpense}
          onDeleteExpense={removeExpense}
          onLogout={handleLogout}
          onReceiptScanned={handleReceiptScanned}
        />
      )}

      {screen === 'add' && (
        <AddExpenseScreen
          initialValues={receiptPrefill}
          initialGroupId={preselectedGroupId}
          editingExpense={editingExpense}
          currentUser={currentUser}
          onSave={saveExpense}
          onBack={() => {
            const returnToGroups = Boolean(
              editingExpense?.group_id || preselectedGroupId
            );
            setReceiptPrefill(null);
            setEditingExpense(null);
            setScreen(returnToGroups ? 'groups' : 'home');
          }}
          userGroups={userGroups}
        />
      )}

      {(screen === 'expenses' || screen === 'budget') && (
        <DetailsScreen
          screen={screen}
          expenses={expenses}
          onAdd={() => setScreen('add')}
          budget={monthlyBudget}
          onSaveBudget={setMonthlyBudget}
          onEditExpense={handleStartEditExpense}
          onDeleteExpense={removeExpense}
        />
      )}

      {screen === 'groups' && (
        <GroupsScreen
          currentUser={currentUser}
          userGroups={userGroups}
          selectedGroupId={activeGroupId}
          onSelectGroup={setActiveGroupId}
          onRefreshGroups={refreshData}
          onAddExpense={handleAddGroupExpense}
          onEditExpense={handleStartEditExpense}
          onReceiptScanned={handleGroupReceiptScanned}
        />
      )}

      <BottomNavbar currentScreen={screen} onNavigate={setScreen} />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
});
