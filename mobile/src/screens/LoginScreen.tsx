import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../auth/AuthProvider';
import { Action, Failure, styles } from '../ui';

export function LoginScreen() {
  const auth = useAuth();
  return <SafeAreaView style={styles.page}><ScrollView contentContainerStyle={[styles.content, { justifyContent: 'center' }]}>
    <Text style={styles.eyebrow}>DOCUMENT MANAGEMENT SYSTEM</Text>
    <Text style={styles.title}>{'Your documents.\nOn the go.'}</Text>
    <Text style={styles.body}>Sign in securely with your existing DMS account to browse your documents.</Text>
    <View style={styles.card}>
      <Text style={styles.heading}>Welcome to DMS Mobile</Text>
      <Text style={styles.body}>Authentication opens in your browser. Your password is never entered or stored in this app.</Text>
      <Action title={auth.busy ? 'Connecting…' : 'Sign in with Keycloak'} disabled={auth.busy} onPress={() => void auth.login()} />
    </View>
    {auth.error && <Failure message={auth.error} />}
  </ScrollView></SafeAreaView>;
}
