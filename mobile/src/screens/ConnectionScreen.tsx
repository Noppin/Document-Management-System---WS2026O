import { ScrollView, Text, View } from 'react-native';
import { config, issuer } from '../config';
import { useAuth } from '../auth/AuthProvider';
import { Action, Failure, styles } from '../ui';

export function ConnectionScreen() {
  const auth = useAuth();
  return <ScrollView style={styles.page} contentContainerStyle={styles.content}>
    <Text style={styles.title}>Connection</Text>
    <View style={styles.card}>
      <Text style={styles.heading}>Server configuration</Text>
      <Text selectable style={styles.body}>API: {config.apiUrl}</Text>
      <Text selectable style={styles.body}>Keycloak: {issuer}</Text>
      <Text style={styles.body}>Client: {config.clientId}</Text>
      <Text style={styles.body}>Change mobile/.env and restart Metro to use a different server.</Text>
    </View>
    <Action title={auth.busy ? 'Signing out…' : 'Sign out'} disabled={auth.busy} onPress={() => void auth.logout()} />
    {auth.error && <Failure message={auth.error} />}
  </ScrollView>;
}
