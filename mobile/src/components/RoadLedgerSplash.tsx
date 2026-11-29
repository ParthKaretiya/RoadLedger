import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const TRACK_WIDTH = 200;

/**
 * Animated startup splash screen matching RoadLedger's light slate & royal blue theme.
 */
export function RoadLedgerSplash({ onReady }: { onReady?: () => void }) {
  const onReadyRef = useRef(onReady);
  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  const [markScale] = useState(() => new Animated.Value(0.7));
  const [markOpacity] = useState(() => new Animated.Value(0));
  const [ringScale] = useState(() => new Animated.Value(0.65));
  const [ringOpacity] = useState(() => new Animated.Value(0));
  const [titleOpacity] = useState(() => new Animated.Value(0));
  const [titleY] = useState(() => new Animated.Value(16));
  const [tagOpacity] = useState(() => new Animated.Value(0));
  const [barProgress] = useState(() => new Animated.Value(0));
  const [pulseScale] = useState(() => new Animated.Value(0.85));

  useEffect(() => {
    let completed = false;
    const finish = () => {
      if (completed) return;
      completed = true;
      onReadyRef.current?.();
    };

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseScale, {
          toValue: 1.45,
          duration: 550,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulseScale, {
          toValue: 0.85,
          duration: 550,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();

    const intro = Animated.sequence([
      Animated.parallel([
        Animated.spring(markScale, {
          toValue: 1,
          friction: 6,
          tension: 85,
          useNativeDriver: true,
        }),
        Animated.timing(markOpacity, {
          toValue: 1,
          duration: 300,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ringScale, {
          toValue: 1,
          duration: 460,
          easing: Easing.out(Easing.back(1.3)),
          useNativeDriver: true,
        }),
        Animated.timing(ringOpacity, {
          toValue: 1,
          duration: 340,
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(titleOpacity, {
          toValue: 1,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(titleY, {
          toValue: 0,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(tagOpacity, {
          toValue: 1,
          duration: 420,
          delay: 80,
          useNativeDriver: true,
        }),
        Animated.timing(barProgress, {
          toValue: 1,
          duration: 850,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(220),
    ]);

    intro.start(({ finished }) => {
      if (finished) {
        pulseLoop.stop();
        finish();
      }
    });

    // Fallback safety timer in case animations are throttled/disabled by OS
    const safetyTimer = setTimeout(() => {
      pulseLoop.stop();
      finish();
    }, 2200);

    return () => {
      clearTimeout(safetyTimer);
      intro.stop();
      pulseLoop.stop();
    };
  }, [
    markScale,
    markOpacity,
    ringScale,
    ringOpacity,
    titleOpacity,
    titleY,
    tagOpacity,
    barProgress,
    pulseScale,
  ]);

  const fillTranslateX = barProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [-TRACK_WIDTH, 0],
  });

  const midNodeOpacity = barProgress.interpolate({
    inputRange: [0.35, 0.55],
    outputRange: [0.25, 1],
    extrapolate: 'clamp',
  });

  const endNodeOpacity = barProgress.interpolate({
    inputRange: [0.8, 1],
    outputRange: [0.25, 1],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.container}>
      <View style={styles.centerBlock}>
        <Animated.View
          style={[
            styles.markRing,
            {
              opacity: ringOpacity,
              transform: [{ scale: ringScale }],
            },
          ]}
        >
          <Animated.View
            style={[
              styles.mark,
              {
                opacity: markOpacity,
                transform: [{ scale: markScale }],
              },
            ]}
          >
            <Ionicons name="navigate" size={26} color="#FFFFFF" />
          </Animated.View>
        </Animated.View>

        <Animated.View
          style={[
            styles.wordmarkBlock,
            {
              opacity: titleOpacity,
              transform: [{ translateY: titleY }],
            },
          ]}
        >
          <Text style={styles.wordmark}>RoadLedger</Text>
          <Animated.Text style={[styles.tagline, { opacity: tagOpacity }]}>
            DISPATCH · TRACKING · ACCOUNTS
          </Animated.Text>
        </Animated.View>
      </View>

      <View style={styles.bottomArea}>
        <View style={styles.routeTrackWrap}>
          <View style={styles.routeTrackBg}>
            <Animated.View
              style={[
                styles.routeTrackFill,
                { transform: [{ translateX: fillTranslateX }] },
              ]}
            />
          </View>

          <View style={[styles.routeNode, styles.routeNodeActive]} />

          <Animated.View
            style={[styles.routeNodeMidWrap, { opacity: midNodeOpacity }]}
          >
            <Animated.View
              style={[styles.liveHalo, { transform: [{ scale: pulseScale }] }]}
            />
            <View style={styles.routeNodeLive} />
          </Animated.View>

          <Animated.View
            style={[
              styles.routeNode,
              styles.routeNodeEnd,
              { opacity: endNodeOpacity },
            ]}
          />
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
    zIndex: 999,
    elevation: 50,
  },
  centerBlock: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
  },
  markRing: {
    padding: 8,
    borderRadius: 26,
    backgroundColor: '#DBEAFE',
  },
  mark: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: '#1D4ED8',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#1D4ED8',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.24,
    shadowRadius: 18,
    elevation: 6,
  },
  wordmarkBlock: {
    alignItems: 'center',
    gap: 6,
  },
  wordmark: {
    fontSize: 30,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.7,
  },
  tagline: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 1.9,
  },
  bottomArea: {
    width: TRACK_WIDTH,
    alignItems: 'center',
    gap: 12,
  },
  routeTrackWrap: {
    width: TRACK_WIDTH,
    height: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'relative',
  },
  routeTrackBg: {
    position: 'absolute',
    left: 4,
    right: 4,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  routeTrackFill: {
    width: TRACK_WIDTH,
    height: '100%',
    backgroundColor: '#1D4ED8',
  },
  routeNode: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#CBD5E1',
    borderWidth: 2,
    borderColor: '#F8FAFC',
  },
  routeNodeActive: {
    backgroundColor: '#1D4ED8',
  },
  routeNodeEnd: {
    backgroundColor: '#1D4ED8',
  },
  routeNodeMidWrap: {
    width: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  liveHalo: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(5, 150, 105, 0.22)',
  },
  routeNodeLive: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#059669',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  versionText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
});
