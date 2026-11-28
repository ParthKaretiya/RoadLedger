import { Stack } from 'expo-router';

export default function AdminTripsLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#FFFFFF' },
        headerTitleStyle: { fontWeight: '700', color: '#0F172A' },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Trips' }} />
      <Stack.Screen name="create" options={{ title: 'Assign New Trip' }} />
    </Stack>
  );
}
