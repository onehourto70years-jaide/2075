import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

interface MacroBarProps {
  label: string;
  value: number;
  unit?: string;
  color: string;
  maxValue?: number;
}

export const MacroBar: React.FC<MacroBarProps> = ({
  label,
  value,
  unit = 'g',
  color,
  maxValue,
}) => {
  const progress = maxValue ? Math.min((value / maxValue) * 100, 100) : 0;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.labelContainer}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <Text style={styles.label}>{label}</Text>
        </View>
        <Text style={styles.value}>
          {value.toFixed(0)}
          <Text style={styles.unit}>{unit}</Text>
        </Text>
      </View>
      {maxValue && (
        <View style={styles.barContainer}>
          <View style={[styles.bar, { width: `${progress}%`, backgroundColor: color }]} />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  labelContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  label: {
    fontSize: 14,
    color: '#94A3B8',
  },
  value: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  unit: {
    fontSize: 12,
    color: '#64748B',
  },
  barContainer: {
    height: 6,
    backgroundColor: '#334155',
    borderRadius: 3,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    borderRadius: 3,
  },
});
