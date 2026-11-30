import { useCallback } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useApi } from '../api/useApi';
import { RootStackParams } from '../navigation';
import { Failure, Loading, styles } from '../ui';
import { useRemote } from './useRemote';

export function DocumentsScreen({ navigation }: NativeStackScreenProps<RootStackParams, 'Documents'>) {
  const api = useApi();
  const load = useCallback((signal: AbortSignal) => api.documents(signal), [api]);
  const { data, loading, error, reload } = useRemote(load);
  if (loading && !data) return <Loading />;
  if (error) return <Failure message={error} retry={reload} />;
  return <FlatList style={styles.page} contentContainerStyle={styles.content}
    data={data ?? []} keyExtractor={(item) => item.id} refreshing={loading} onRefresh={reload}
    ListHeaderComponent={<View style={{ gap: 8, marginBottom: 10 }}>
      <Text style={styles.eyebrow}>YOUR LIBRARY</Text><Text style={styles.title}>Documents</Text>
      <Text style={styles.body}>{data?.length ?? 0} documents · Pull down to refresh</Text>
    </View>}
    ListEmptyComponent={<View style={styles.card}>
      <Text style={styles.heading}>No documents yet</Text>
      <Text style={styles.body}>Upload a PDF through the web application, then refresh this list.</Text>
    </View>}
    ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
    renderItem={({ item }) => <Pressable style={styles.card} accessibilityRole="button"
      accessibilityLabel={`Open ${item.fileName}`} onPress={() => navigation.navigate('DocumentDetail', { id: item.id })}>
      <Text style={styles.heading}>{item.fileName}</Text>
      <Text style={styles.body}>{item.contentType} · {Math.ceil(item.fileSize / 1024)} KB</Text>
      <Text style={styles.body}>{new Date(item.createdAt).toLocaleDateString()}</Text>
    </Pressable>} />;
}
