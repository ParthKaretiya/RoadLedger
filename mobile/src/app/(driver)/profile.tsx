import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@/hooks/useAuth';
import { resolveAssetUrl, uploadLicensePhoto } from '@/services/api';
import { CameraCaptureModal } from '@/components/CameraCaptureModal';

export default function DriverProfileScreen() {
  const { user, signOut, refreshUser } = useAuth();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const licenseUri = resolveAssetUrl(user?.licensePhotoUrl);

  const handleCapture = async (uri: string) => {
    setUploading(true);
    try {
      await uploadLicensePhoto(uri);
      await refreshUser();
    } catch (err: any) {
      Alert.alert(
        'Upload Failed',
        err?.response?.data?.error || 'Could not upload license photo'
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={28} color="#059669" />
          </View>
          <View style={styles.infoBlock}>
            <Text style={styles.name}>{user?.name}</Text>
            <Text style={styles.phone}>{user?.phone}</Text>
          </View>
          <View style={styles.rolePill}>
            <Text style={styles.roleText}>DRIVER</Text>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Driving License</Text>
        <Text style={styles.sectionHint}>
          Keep a clear photo of your driving license on file for verification.
        </Text>

        {licenseUri ? (
          <Image
            source={{ uri: licenseUri }}
            style={styles.licenseImage}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.emptyLicense}>
            <Ionicons name="card-outline" size={34} color="#94A3B8" />
            <Text style={styles.emptyText}>No license photo uploaded yet</Text>
          </View>
        )}

        <Pressable
          style={[styles.primaryBtn, uploading && styles.disabled]}
          onPress={() => setCameraOpen(true)}
          disabled={uploading}
        >
          {uploading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="camera-outline" size={20} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                {licenseUri ? 'Update License Photo' : 'Capture License Photo'}
              </Text>
            </>
          )}
        </Pressable>
      </View>

      <Pressable style={styles.signOutBtn} onPress={signOut}>
        <Ionicons name="log-out-outline" size={18} color="#DC2626" />
        <Text style={styles.signOutText}>Sign Out</Text>
      </Pressable>

      <CameraCaptureModal
        visible={cameraOpen}
        title="Capture Driving License"
        onClose={() => setCameraOpen(false)}
        onCapture={handleCapture}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 16,
    backgroundColor: '#F8FAFC',
    flexGrow: 1,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#D1FAE5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoBlock: { flex: 1, gap: 2 },
  name: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  phone: { fontSize: 14, color: '#64748B' },
  rolePill: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  roleText: { fontSize: 11, fontWeight: '800', color: '#065F46' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  sectionHint: { fontSize: 13, color: '#64748B' },
  licenseImage: {
    width: '100%',
    height: 190,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  emptyLicense: {
    height: 150,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  emptyText: { fontSize: 13, color: '#64748B' },
  primaryBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingVertical: 13,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.6 },
  signOutBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  signOutText: { color: '#DC2626', fontSize: 15, fontWeight: '600' },
});
