import { ActivityIndicator, StyleSheet, View } from 'react-native';

/**
 * Splash handoff route; RootLayout redirects once token and role finish loading.
 */
export default function IndexScreen() {
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#1D4ED8" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
