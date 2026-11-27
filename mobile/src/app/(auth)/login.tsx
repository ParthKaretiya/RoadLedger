import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAuth } from '@/hooks/useAuth';
import { API_BASE_URL, fetchHealth } from '@/services/api';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const router = useRouter();

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'phone' | 'password' | null>(
    null
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);

  const checkApiHealth = () => {
    setApiOnline(null);
    fetchHealth()
      .then(() => setApiOnline(true))
      .catch(() => setApiOnline(false));
  };

  useEffect(() => {
    let active = true;
    fetchHealth()
      .then(() => {
        if (active) setApiOnline(true);
      })
      .catch(() => {
        if (active) setApiOnline(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLogin = async () => {
    if (!phone.trim() || !password) {
      setError('Enter your phone number and password.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const signedInUser = await signIn(phone.trim(), password);
      if (signedInUser.role === 'admin') {
        router.replace('/(admin)/dashboard');
      } else {
        router.replace('/(driver)/my-trip');
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.error ||
        err?.message ||
        'Unable to sign in. Check your credentials and server.';
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topBar}>
            <View style={styles.brandRow}>
              <View style={styles.brandMark}>
                <Ionicons name="navigate" size={16} color="#FFFFFF" />
              </View>
              <Text style={styles.brandName}>RoadLedger</Text>
            </View>

            <Pressable onPress={checkApiHealth} style={styles.statusBtn}>
              <View
                style={[
                  styles.statusDot,
                  apiOnline === true
                    ? styles.dotOnline
                    : apiOnline === false
                      ? styles.dotOffline
                      : styles.dotChecking,
                ]}
              />
              <Text style={styles.statusText}>
                {apiOnline === true
                  ? 'Connected'
                  : apiOnline === false
                    ? 'Offline · Retry'
                    : 'Connecting'}
              </Text>
            </Pressable>
          </View>

          {apiOnline === false ? (
            <Pressable onPress={checkApiHealth} style={styles.offlineBanner}>
              <Ionicons name="cloud-offline-outline" size={15} color="#991B1B" />
              <Text style={styles.offlineBannerText} numberOfLines={1}>
                Cannot reach {API_BASE_URL}
              </Text>
              <Text style={styles.offlineRetry}>Retry</Text>
            </Pressable>
          ) : null}

          <View style={styles.main}>
            <View style={styles.headingBlock}>
              <Text style={styles.heading}>Sign in</Text>
              <Text style={styles.subheading}>
                Use your owner or driver phone number to continue.
              </Text>
            </View>

            <View style={styles.form}>
              <View style={styles.field}>
                <Text style={styles.label}>Phone number</Text>
                <View
                  style={[
                    styles.inputBox,
                    focusedField === 'phone' && styles.inputBoxFocused,
                  ]}
                >
                  <Text style={styles.prefix}>+91</Text>
                  <View style={styles.prefixDivider} />
                  <TextInput
                    style={styles.phoneInput}
                    value={phone}
                    onChangeText={(txt) => {
                      setPhone(txt);
                      if (error) setError(null);
                    }}
                    onFocus={() => setFocusedField('phone')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="9999999999"
                    placeholderTextColor="#94A3B8"
                    keyboardType="phone-pad"
                    autoCapitalize="none"
                  />
                </View>
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Password</Text>
                <View
                  style={[
                    styles.inputBox,
                    focusedField === 'password' && styles.inputBoxFocused,
                  ]}
                >
                  <TextInput
                    style={styles.passwordInput}
                    value={password}
                    onChangeText={(txt) => {
                      setPassword(txt);
                      if (error) setError(null);
                    }}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Enter your password"
                    placeholderTextColor="#94A3B8"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    returnKeyType="done"
                    onSubmitEditing={handleLogin}
                  />
                  <Pressable
                    onPress={() => setShowPassword((prev) => !prev)}
                    style={styles.eyeBtn}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color="#64748B"
                    />
                  </Pressable>
                </View>
              </View>

              {error ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={16} color="#B91C1C" />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                style={({ pressed }) => [
                  styles.submitBtn,
                  pressed && styles.pressed,
                  submitting && styles.disabled,
                ]}
                onPress={handleLogin}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitText}>Continue</Text>
                )}
              </Pressable>
            </View>
          </View>

          <View style={styles.footer}>
            {__DEV__ ? (
              <View style={styles.quickRow}>
                <Text style={styles.quickLabel}>Quick fill:</Text>
                <Pressable
                  style={styles.quickLink}
                  onPress={() => {
                    setPhone('9999999999');
                    setPassword('admin123');
                    setError(null);
                  }}
                >
                  <Text style={styles.quickLinkText}>Owner</Text>
                </Pressable>
                <Pressable
                  style={styles.quickLink}
                  onPress={() => {
                    setPhone('8888888888');
                    setPassword('driver123');
                    setError(null);
                  }}
                >
                  <Text style={styles.quickLinkText}>Driver</Text>
                </Pressable>
              </View>
            ) : null}
            <Text style={styles.footerNote}>
              Accounts are provisioned by your fleet administrator.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 28,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  brandMark: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#1D4ED8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  dotOnline: { backgroundColor: '#059669' },
  dotOffline: { backgroundColor: '#DC2626' },
  dotChecking: { backgroundColor: '#94A3B8' },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  offlineBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#991B1B',
    fontWeight: '500',
  },
  offlineRetry: {
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
  },
  main: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 28,
    gap: 28,
  },
  headingBlock: {
    gap: 6,
  },
  heading: {
    fontSize: 30,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.6,
  },
  subheading: {
    fontSize: 15,
    lineHeight: 21,
    color: '#64748B',
  },
  form: {
    gap: 18,
  },
  field: {
    gap: 7,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 52,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
  },
  inputBoxFocused: {
    borderColor: '#1D4ED8',
    borderWidth: 1.5,
  },
  prefix: {
    fontSize: 15,
    fontWeight: '600',
    color: '#475569',
  },
  prefixDivider: {
    width: 1,
    height: 20,
    backgroundColor: '#E2E8F0',
    marginHorizontal: 12,
  },
  phoneInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    color: '#0F172A',
    paddingVertical: 0,
  },
  passwordInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    color: '#0F172A',
    paddingVertical: 0,
  },
  eyeBtn: {
    paddingLeft: 10,
    paddingVertical: 8,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '500',
  },
  submitBtn: {
    height: 52,
    backgroundColor: '#1D4ED8',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
  },
  pressed: {
    opacity: 0.9,
  },
  disabled: {
    opacity: 0.6,
  },
  submitText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  footer: {
    gap: 12,
    alignItems: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickLabel: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '500',
  },
  quickLink: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    backgroundColor: '#EFF6FF',
  },
  quickLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  footerNote: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
  },
});
