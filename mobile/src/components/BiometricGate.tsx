import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';

/**
 * Wraps sensitive admin screens (Reports) behind a biometric / device-passcode
 * prompt whenever the tab comes into focus or returns from background.
 */
export function BiometricGate({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [noDeviceSecurity, setNoDeviceSecurity] = useState(false);
  const promptingRef = useRef(false);

  const authenticate = useCallback(async () => {
    if (promptingRef.current) return;
    promptingRef.current = true;
    setChecking(true);
    setMessage(null);

    try {
      const securityLevel = await LocalAuthentication.getEnrolledLevelAsync();
      if (securityLevel === LocalAuthentication.SecurityLevel.NONE) {
        setNoDeviceSecurity(true);
        setMessage(
          'No fingerprint, Face ID, or device PIN is configured on this device.'
        );
        return;
      }

      setNoDeviceSecurity(false);
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock RoadLedger Reports',
        fallbackLabel: 'Use Device Passcode',
        cancelLabel: 'Cancel',
        disableDeviceFallback: false,
      });

      if (result.success) {
        setUnlocked(true);
      } else {
        setUnlocked(false);
        setMessage('Authentication cancelled or failed. Tap below to retry.');
      }
    } catch (err) {
      setUnlocked(false);
      setMessage(
        err instanceof Error ? err.message : 'Biometric check unavailable'
      );
    } finally {
      setChecking(false);
      promptingRef.current = false;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setUnlocked(false);
      authenticate();

      const sub = AppState.addEventListener('change', (nextState) => {
        if (nextState !== 'active') {
          setUnlocked(false);
        }
      });

      return () => {
        sub.remove();
        setUnlocked(false);
      };
    }, [authenticate])
  );

  if (unlocked) {
    return <>{children}</>;
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.iconWrap}>
          <Ionicons name="lock-closed" size={32} color="#1D4ED8" />
        </View>
        <Text style={styles.title}>Reports Locked</Text>
        <Text style={styles.subtitle}>
          Profit, expenses, and payroll settlement sheets require owner
          authentication.
        </Text>

        {message ? <Text style={styles.errorText}>{message}</Text> : null}

        <Pressable
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
          onPress={authenticate}
          disabled={checking}
        >
          {checking ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>Unlock with Biometrics</Text>
          )}
        </Pressable>

        {__DEV__ && noDeviceSecurity ? (
          <Pressable
            style={styles.devButton}
            onPress={() => setUnlocked(true)}
          >
            <Text style={styles.devButtonText}>
              Dev Mode: Continue Without Lock Screen
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
  },
  errorText: {
    fontSize: 13,
    color: '#B91C1C',
    textAlign: 'center',
  },
  button: {
    width: '100%',
    backgroundColor: '#1D4ED8',
    paddingVertical: 13,
    borderRadius: 10,
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  devButton: {
    paddingVertical: 8,
  },
  devButtonText: {
    color: '#64748B',
    fontSize: 13,
    textDecorationLine: 'underline',
  },
});
