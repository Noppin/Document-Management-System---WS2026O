import { useCallback } from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useApi } from '../api/useApi';
import { RootStackParams } from '../navigation';
import { Action, Failure, Loading, styles } from '../ui';
import { useRemote } from './useRemote';
import { AiSummaryCard } from './AiSummaryCard';

export function DocumentDetailScreen({ route }: NativeStackScreenProps<RootStackParams, 'DocumentDetail'>) {
  const api = useApi();
  const load = useCallback((signal: AbortSignal) => api.document(route.params.id, signal), [api, route.params.id]);
  const { data, loading, error, reload } = useRemote(load);
  if (loading) return <Loading label="Loading document…" />;
  if (error) return <Failure message={error} retry={reload} />;
  if (!data) return <Failure message="Document not found." retry={reload} />;
  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <Text style={styles.eyebrow}>DOCUMENT DETAILS</Text>
    <Text style={styles.title}>{data.fileName}</Text>
    <View style={styles.card}>
      <Text style={styles.heading}>Metadata</Text>
      <Text style={styles.body}>Type: {data.contentType}</Text>
      <Text style={styles.body}>Size: {Math.ceil(data.fileSize / 1024)} KB</Text>
      <Text style={styles.body}>Uploaded: {new Date(data.createdAt).toLocaleString()}</Text>
      <Text selectable style={styles.body}>ID: {data.id}</Text>
    </View>
    <AiSummaryCard summary={data.aiSummary} />
    <Action title="Refresh document" onPress={reload} />
  </ScrollView>;
}
