import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/**
 * Clean startup splash screen matching RoadLedger's light slate & royal blue theme.
 */
export function RoadLedgerSplash({ onReady }: { onReady?: () => void }) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(10));
  const [barProgress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(barProgress, {
        toValue: 1,
        duration: 780,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: false,
      }),
    ]);

    anim.start(() => {
      onReady?.();
    });

    return () => anim.stop();
  }, [opacity, translateY, barProgress, onReady]);

  const progressWidth = barProgress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.centerBlock,
          { opacity, transform: [{ translateY }] },
        ]}
      >
        <View style={styles.markRing}>
          <View style={styles.mark}>
            <Ionicons name="navigate" size={24} color="#FFFFFF" />
          </View>
        </View>

        <View style={styles.wordmarkBlock}>
          <Text style={styles.wordmark}>RoadLedger</Text>
          <Text style={styles.tagline}>DISPATCH · TRACKING · ACCOUNTS</Text>
        </View>
      </Animated.View>

      <View style={styles.bottomArea}>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
        </View>
        <Text style={styles.versionText}>Fleet Operations Suite</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#F8FAFC',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 64,
    paddingHorizontal: 32,
    zIndex: 50,
  },
  centerBlock: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 18,
  },
  markRing: {
    padding: 6,
    borderRadius: 22,
    backgroundColor: '#DBEAFE',
  },
  mark: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: '#1D4ED8',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#1D4ED8',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 4,
  },
  wordmarkBlock: {
    alignItems: 'center',
    gap: 6,
  },
  wordmark: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.6,
  },
  tagline: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 1.8,
  },
  bottomArea: {
    width: '100%',
    maxWidth: 200,
    alignItems: 'center',
    gap: 10,
  },
  progressTrack: {
    width: '100%',
    height: 3,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#1D4ED8',
    borderRadius: 2,
  },
  versionText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
});
