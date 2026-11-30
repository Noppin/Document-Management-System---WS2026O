import React from 'react';
import { Text, View } from 'react-native';
import { styles } from '../ui';

export function AiSummaryCard({ summary }: { summary?: string | null }) {
  return <View style={styles.card}>
    <Text style={styles.heading}>AI summary</Text>
    <Text selectable style={styles.body}>
      {summary?.trim() || 'No AI summary available yet. Try refreshing after processing.'}
    </Text>
  </View>;
}
