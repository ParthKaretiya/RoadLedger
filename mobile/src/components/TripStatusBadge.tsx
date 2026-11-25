import { StyleSheet, Text, View } from 'react-native';
import { TripStatus } from '@/types/fleet';

const STATUS_META: Record<
  TripStatus,
  { label: string; bg: string; fg: string }
> = {
  assigned: { label: 'Assigned', bg: '#DBEAFE', fg: '#1E40AF' },
  accepted: { label: 'Accepted', bg: '#E0E7FF', fg: '#3730A3' },
  rejected: { label: 'Rejected', bg: '#FEE2E2', fg: '#991B1B' },
  in_progress: { label: 'In Progress', bg: '#FEF3C7', fg: '#92400E' },
  arrived_drop: { label: 'Arrived Drop', bg: '#CCFBF1', fg: '#115E59' },
  completed: { label: 'Completed', bg: '#DCFCE7', fg: '#166534' },
  settled: { label: 'Settled', bg: '#F1F5F9', fg: '#334155' },
};

export function TripStatusBadge({ status }: { status: TripStatus }) {
  const meta = STATUS_META[status] || {
    label: status,
    bg: '#F1F5F9',
    fg: '#334155',
  };

  return (
    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
      <Text style={[styles.text, { color: meta.fg }]}>{meta.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
});
