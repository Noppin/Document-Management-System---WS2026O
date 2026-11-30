import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Pressable, StatusBar, Text } from 'react-native';
import { AuthProvider, useAuth } from './src/auth/AuthProvider';
import { RootStackParams } from './src/navigation';
import { ConnectionScreen } from './src/screens/ConnectionScreen';
import { DocumentDetailScreen } from './src/screens/DocumentDetailScreen';
import { DocumentsScreen } from './src/screens/DocumentsScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { colors, Loading, styles } from './src/ui';

const Stack = createNativeStackNavigator<RootStackParams>();

function Routes() {
  const { ready, signedIn } = useAuth();
  if (!ready) return <Loading label="Restoring session…" />;
  if (!signedIn) return <LoginScreen />;
  return <NavigationContainer><Stack.Navigator screenOptions={{
    headerTintColor: colors.ink, contentStyle: { backgroundColor: colors.background },
  }}>
    <Stack.Screen name="Documents" component={DocumentsScreen} options={({ navigation }: NativeStackScreenProps<RootStackParams, 'Documents'>) => ({
      title: 'DMS Mobile',
      headerRight: () => <Pressable accessibilityRole="button" accessibilityLabel="Open connection settings"
        onPress={() => navigation.navigate('Connection')}><Text style={styles.headerButton}>Account</Text></Pressable>,
    })} />
    <Stack.Screen name="DocumentDetail" component={DocumentDetailScreen} options={{ title: 'Document' }} />
    <Stack.Screen name="Connection" component={ConnectionScreen} options={{ title: 'Account' }} />
  </Stack.Navigator></NavigationContainer>;
}

export default function App() {
  return <SafeAreaProvider><StatusBar barStyle="dark-content" />
    <AuthProvider><Routes /></AuthProvider>
  </SafeAreaProvider>;
}
