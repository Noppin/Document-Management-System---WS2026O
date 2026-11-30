import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

export const colors = { ink: '#16243b', muted: '#53657b', blue: '#2354b5', background: '#f3f6fb', border: '#dce3ef' };

export function Action({ title, onPress, disabled = false }: {
  title: string; onPress: () => void; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.button, (pressed || disabled) && { opacity: 0.55 }]}>
    <Text style={styles.buttonText}>{title}</Text>
  </Pressable>;
}

export function Loading({ label = 'Loading documents…' }: { label?: string }) {
  return <View style={styles.state} accessibilityRole="progressbar" accessibilityLabel={label}>
    <ActivityIndicator size="large" color={colors.blue} /><Text style={styles.body}>{label}</Text>
  </View>;
}

export function Failure({ message, retry }: { message: string; retry?: () => void }) {
  return <View style={styles.state}>
    <Text accessibilityRole="alert" style={styles.error}>{message}</Text>
    {retry && <Action title="Try again" onPress={retry} />}
  </View>;
}

export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { padding: 22, gap: 18, flexGrow: 1 },
  title: { color: colors.ink, fontSize: 30, fontWeight: '700' },
  heading: { color: colors.ink, fontSize: 20, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 16, lineHeight: 24 },
  eyebrow: { color: colors.blue, fontSize: 13, fontWeight: '700', letterSpacing: 2 },
  card: { backgroundColor: '#fff', padding: 20, borderRadius: 16, borderColor: colors.border, borderWidth: 1, gap: 8 },
  state: { padding: 24, gap: 18, alignItems: 'center' },
  error: { color: '#a22222', fontSize: 16, lineHeight: 24 },
  button: { backgroundColor: colors.blue, paddingVertical: 14, paddingHorizontal: 22, borderRadius: 12, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  headerButton: { color: colors.blue, padding: 8, fontWeight: '600' },
});
