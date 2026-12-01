import React, { useState } from 'react';
import {
  View, Text, TextInput, Pressable, StyleSheet, Alert,
} from 'react-native';
import { BLUE, DARK, GRAY, currency } from '../constants/theme';

const RING_SIZE = 112;
const RING_RADIUS = RING_SIZE / 2;
const RING_THICKNESS = 12;

interface BudgetCardProps {
  total: number;
  budget: number;
  onSaveBudget: (value: number) => void;
}

export const BudgetCard: React.FC<BudgetCardProps> = ({
  total,
  budget,
  onSaveBudget,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');

  const percent = budget > 0 ? Math.max(0, Math.round((total / budget) * 100)) : 0;
  const remaining = budget - total;
  const progress = Math.min(100, Math.max(0, percent));
  const sweep = progress * 3.6;

  const currentMonth = new Date().toLocaleDateString('en-CA', {
    month: 'long',
    year: 'numeric',
  });

  const startEditing = () => {
    setBudgetInput(budget.toFixed(2));
    setIsEditing(true);
  };

  const saveBudget = () => {
    const trimmedInput = budgetInput.trim();
    const amountPattern = /^\d+(\.\d{1,2})?$/;

    if (!amountPattern.test(trimmedInput)) {
      Alert.alert(
        'Invalid Budget',
        'Please enter a valid amount with up to 2 decimal places.'
      );
      return;
    }

    const value = Number(trimmedInput);

    if (!Number.isFinite(value) || value <= 0) {
      Alert.alert(
        'Invalid Budget',
        'Budget must be greater than $0.00.'
      );
      return;
    }

    onSaveBudget(value);
    setIsEditing(false);
  };

  return (
    <View style={styles.card}>
      <View style={styles.between}>
        <View>
          <Text style={styles.cardTitle}>▣ Monthly Budget</Text>
          <Text style={styles.subtext}>{currentMonth}</Text>
        </View>

        <Pressable
          onPress={() => {
            if (isEditing) {
              setIsEditing(false);
            } else {
              startEditing();
            }
          }}
        >
          <Text style={styles.editText}>
            {isEditing ? 'Cancel' : 'Edit'}
          </Text>
        </Pressable>
      </View>

      {isEditing && (
        <View style={styles.editContainer}>
          <Text style={styles.fieldLabel}>
            Monthly Budget (CAD)
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Enter monthly budget"
            keyboardType="decimal-pad"
            value={budgetInput}
            onChangeText={setBudgetInput}
          />

          <Pressable
            style={styles.saveButton}
            onPress={saveBudget}
          >
            <Text style={styles.saveText}>Save Budget</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.budgetContent}>
        <View style={styles.circle}>
          {progress === 100 ? (
            <View style={[styles.fullRing, styles.ringFill]} />
          ) : progress > 0 && (
            <>
              <View style={[styles.ringClip, styles.rightHalf]}>
                <View
                  style={[
                    styles.ringRotor,
                    styles.rightRotor,
                    { transform: [{ rotate: `${Math.min(180, sweep)}deg` }] },
                  ]}
                >
                  <View style={[styles.ringHalf, styles.leftFill]} />
                </View>
              </View>
              {sweep > 180 && (
                <View style={[styles.ringClip, styles.leftHalf]}>
                  <View
                    style={[
                      styles.ringRotor,
                      { transform: [{ rotate: `${sweep - 180}deg` }] },
                    ]}
                  >
                    <View style={[styles.ringHalf, styles.rightFill]} />
                  </View>
                </View>
              )}
            </>
          )}
          <View style={styles.circleCenter}>
            <Text style={styles.percentText}>{percent}%</Text>
            <Text style={styles.subtext}>Used</Text>
          </View>
        </View>

        <View style={{ flex: 1, marginLeft: 20 }}>
          <Text style={styles.totalText}>
            {total < 0 ? `+${currency(-total)}` : currency(total)}
          </Text>
          <Text style={styles.subtext}>
            {total < 0 ? 'Net received' : `of ${currency(budget)}`}
          </Text>

          <Text
            style={[
              styles.remainingText,
              remaining < 0 && { color: '#D95353' },
            ]}
          >
            {remaining >= 0
              ? `${currency(remaining)} remaining`
              : `${currency(-remaining)} over budget`}
          </Text>
        </View>
      </View>

      <View style={styles.progressTrack}>
        <View
          style={[styles.progressBar, { width: `${progress}%` }]}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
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
  between: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: DARK,
  },
  subtext: {
    color: GRAY,
    fontSize: 13,
    marginTop: 4,
  },
  editText: {
    color: BLUE,
    fontSize: 14,
    fontWeight: '700',
  },
  editContainer: {
    marginTop: 20,
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: DARK,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#DDE4EF',
    backgroundColor: '#FAFBFE',
    borderRadius: 12,
    padding: 14,
    fontSize: 16,
    color: DARK,
  },
  saveButton: {
    marginTop: 12,
    padding: 14,
    backgroundColor: BLUE,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  budgetContent: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 20,
  },
  circle: {
    width: RING_SIZE,
    height: RING_SIZE,
    borderRadius: RING_RADIUS,
    backgroundColor: '#E6EDF9',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullRing: {
    ...StyleSheet.absoluteFill,
    borderRadius: RING_RADIUS,
  },
  ringFill: { backgroundColor: BLUE },
  ringClip: {
    position: 'absolute',
    width: RING_RADIUS,
    height: RING_SIZE,
    top: 0,
    overflow: 'hidden',
  },
  leftHalf: { left: 0 },
  rightHalf: { left: RING_RADIUS },
  ringRotor: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: RING_SIZE,
    height: RING_SIZE,
  },
  rightRotor: { left: -RING_RADIUS },
  ringHalf: {
    position: 'absolute',
    top: 0,
    width: RING_RADIUS,
    height: RING_SIZE,
    backgroundColor: BLUE,
  },
  leftFill: {
    left: 0,
    borderTopLeftRadius: RING_RADIUS,
    borderBottomLeftRadius: RING_RADIUS,
  },
  rightFill: {
    right: 0,
    borderTopRightRadius: RING_RADIUS,
    borderBottomRightRadius: RING_RADIUS,
  },
  circleCenter: {
    width: RING_SIZE - 2 * RING_THICKNESS,
    height: RING_SIZE - 2 * RING_THICKNESS,
    borderRadius: RING_RADIUS - RING_THICKNESS,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentText: {
    fontSize: 23,
    fontWeight: '800',
    color: DARK,
  },
  totalText: {
    fontSize: 25,
    fontWeight: '800',
    color: DARK,
  },
  remainingText: {
    color: '#338760',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 12,
  },
  progressTrack: {
    height: 8,
    borderRadius: 8,
    backgroundColor: '#E9EDF5',
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: BLUE,
    borderRadius: 8,
  },
});
