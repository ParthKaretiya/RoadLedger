import { ActivityIndicator, StyleSheet, View } from 'react-native';

/**
 * Splash handoff route; RootLayout redirects once token and role finish loading.
 */
export default function IndexScreen() {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#F59E0B" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
