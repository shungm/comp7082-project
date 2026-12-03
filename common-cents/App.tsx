import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Alert, BackHandler, StyleSheet, View, Text } from 'react-native';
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
  getGroupExpenses,
  addExpenseToDB,
  updateExpenseInDB,
  addGroupExpenseWithSplits,
  updateGroupExpenseWithSplits,
  deleteExpenseFromDB,
  getUserGroups,
  saveGroupOrder,
  saveMerchantCategory,
} from './src/db/database';

function MainApp() {
  const [screen, setScreen] = useState<Screen>('home');
  const [expenseReturnScreen, setExpenseReturnScreen] = useState<Screen>('home');
  const [homeResetVersion, setHomeResetVersion] = useState(0);
  const lastHomePage = useRef('overview');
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

  useEffect(() => {
    if (screen !== 'add') return;

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setScreen(expenseReturnScreen);
      return true;
    });

    return () => subscription.remove();
  }, [screen, expenseReturnScreen]);

  const navigate = (destination: Screen) => {
    if (destination === 'add' && screen !== 'add') {
      setExpenseReturnScreen(screen);
    }
    setScreen(destination);
  };

  const navigateFromTab = (destination: Screen) => {
    if (destination === 'home') {
      lastHomePage.current = 'overview';
      setHomeResetVersion((version) => version + 1);
    }
    if (destination === 'groups') {
      setActiveGroupId(null);
    }
    navigate(destination);
  };

  const refreshData = () => {
    if (currentUser) {
      const loadedExpenses = getExpensesForUser(currentUser);
      setExpenses(loadedExpenses);
      const groups = getUserGroups(currentUser);
      setUserGroups(groups);
    }
  };

  const handleMoveGroup = (groupId: string, offset: -1 | 1) => {
    if (!currentUser) return;

    const index = userGroups.findIndex((group) => group.id === groupId);
    const targetIndex = index + offset;
    if (index < 0 || targetIndex < 0 || targetIndex >= userGroups.length) return;

    const nextGroups = [...userGroups];
    const [group] = nextGroups.splice(index, 1);
    nextGroups.splice(targetIndex, 0, group);

    try {
      saveGroupOrder(currentUser, nextGroups.map((item) => item.id));
      setUserGroups(nextGroups);
    } catch (error) {
      console.error('Failed to save group order:', error);
      Alert.alert('Could not reorder groups', 'Please try again.');
    }
  };

  const handleReceiptScanned = (data: ParsedReceipt) => {
    setEditingExpense(null);
    setReceiptPrefill(data);
    navigate('add');
  };

  const handleAddGroupExpense = (groupId: string) => {
    setEditingExpense(null);
    setPreselectedGroupId(groupId);
    navigate('add');
  };

  const handleGroupReceiptScanned = (data: ParsedReceipt, groupId: string) => {
    setEditingExpense(null);
    setReceiptPrefill(data);
    setPreselectedGroupId(groupId);
    navigate('add');
  };

  const handleStartEditExpense = (expense: Expense | GroupExpenseItem) => {
    setReceiptPrefill(null);
    setPreselectedGroupId(expense.group_id);
    const groupExpense = expense.group_id && !('splits' in expense)
      ? getGroupExpenses(expense.group_id).find((item) => item.id === expense.id)
      : undefined;
    setEditingExpense(groupExpense ?? expense);
    navigate('add');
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
      if (targetExpense.group_id) {
        if (editingExpense) {
          updateGroupExpenseWithSplits(targetExpense, splits ?? []);
        } else {
          addGroupExpenseWithSplits(targetExpense, splits ?? []);
        }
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
      setScreen(expenseReturnScreen);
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
    lastHomePage.current = 'overview';
    setExpenseReturnScreen('home');
    setScreen('home');
  };

  const expensesForDetails = useMemo(() => {
    if (screen !== 'expenses') return expenses;

    const groupExpenses = userGroups.flatMap((group) =>
      getGroupExpenses(group.id).filter((expense) => expense.is_settlement !== 1)
    );
    const byId = new Map(expenses.map((expense) => [expense.id, expense]));
    for (const expense of groupExpenses) {
      byId.set(expense.id, { ...byId.get(expense.id), ...expense });
    }
    return [...byId.values()].sort((a, b) => b.id.localeCompare(a.id));
  }, [screen, expenses, userGroups]);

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
          key={homeResetVersion}
          initialPageKey={lastHomePage.current}
          onPageChange={(pageKey) => {
            lastHomePage.current = pageKey;
          }}
          expenses={expenses}
          currentUser={currentUser}
          userGroups={userGroups}
          onNavigate={navigate}
          onOpenGroup={(groupId) => {
            setActiveGroupId(groupId);
            setScreen('groups');
          }}
          onMoveGroup={handleMoveGroup}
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
          onBack={() => setScreen(expenseReturnScreen)}
          userGroups={userGroups}
        />
      )}

      {(screen === 'expenses' || screen === 'budget') && (
        <DetailsScreen
          screen={screen}
          expenses={expensesForDetails}
          userGroups={userGroups}
          onAdd={() => navigate('add')}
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
          onMoveGroup={handleMoveGroup}
          onRefreshGroups={refreshData}
          onAddExpense={handleAddGroupExpense}
          onEditExpense={handleStartEditExpense}
          onReceiptScanned={handleGroupReceiptScanned}
        />
      )}

      <BottomNavbar currentScreen={screen} onNavigate={navigateFromTab} />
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
