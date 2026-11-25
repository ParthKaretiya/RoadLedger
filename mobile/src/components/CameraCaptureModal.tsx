import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';

interface CameraCaptureModalProps {
  visible: boolean;
  title?: string;
  onClose: () => void;
  onCapture: (uri: string) => void | Promise<void>;
}

/**
 * Reusable in-app camera capture modal that resizes and compresses
 * captured photos to JPEG quality 0.5 before handing back the file URI.
 */
export function CameraCaptureModal({
  visible,
  title = 'Capture Photo',
  onClose,
  onCapture,
}: CameraCaptureModalProps) {
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [facing, setFacing] = useState<CameraType>('back');
  const [cameraReady, setCameraReady] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const resetAndClose = () => {
    setPreviewUri(null);
    setCameraReady(false);
    setBusy(false);
    onClose();
  };

  const handleTakePhoto = async () => {
    if (!cameraRef.current || !cameraReady || busy) return;
    setBusy(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.5,
      });
      if (!photo?.uri) return;

      const context = ImageManipulator.manipulate(photo.uri);
      if (photo.width > 960) {
        context.resize({ width: 960 });
      }
      const rendered = await context.renderAsync();
      const compressed = await rendered.saveAsync({
        compress: 0.5,
        format: SaveFormat.JPEG,
      });
      setPreviewUri(compressed.uri);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!previewUri || busy) return;
    setBusy(true);
    try {
      await onCapture(previewUri);
      setPreviewUri(null);
      setCameraReady(false);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={resetAndClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={resetAndClose} style={styles.headerBtn}>
            <Ionicons name="close" size={26} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.headerTitle}>{title}</Text>
          <Pressable
            onPress={() =>
              setFacing((prev) => (prev === 'back' ? 'front' : 'back'))
            }
            style={styles.headerBtn}
          >
            <Ionicons name="camera-reverse-outline" size={24} color="#FFFFFF" />
          </Pressable>
        </View>

        {!permission ? (
          <View style={styles.center}>
            <ActivityIndicator color="#FFFFFF" />
          </View>
        ) : !permission.granted ? (
          <View style={styles.permissionBox}>
            <Ionicons name="camera-outline" size={48} color="#94A3B8" />
            <Text style={styles.permissionTitle}>Camera Access Needed</Text>
            <Text style={styles.permissionText}>
              Allow camera access to capture your document or receipt photo.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={requestPermission}>
              <Text style={styles.primaryBtnText}>Grant Permission</Text>
            </Pressable>
          </View>
        ) : previewUri ? (
          <View style={styles.previewWrap}>
            <Image
              source={{ uri: previewUri }}
              style={styles.previewImage}
              resizeMode="contain"
            />
            <View style={styles.previewActions}>
              <Pressable
                style={[styles.actionBtn, styles.retakeBtn]}
                onPress={() => setPreviewUri(null)}
                disabled={busy}
              >
                <Text style={styles.retakeText}>Retake</Text>
              </Pressable>
              <Pressable
                style={[styles.actionBtn, styles.useBtn]}
                onPress={handleConfirm}
                disabled={busy}
              >
                {busy ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.useText}>Use Photo</Text>
                )}
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              ref={cameraRef}
              style={styles.camera}
              facing={facing}
              onCameraReady={() => setCameraReady(true)}
            />
            <View style={styles.shutterBar}>
              <Pressable
                style={styles.shutterOuter}
                onPress={handleTakePhoto}
                disabled={!cameraReady || busy}
              >
                {busy ? (
                  <ActivityIndicator color="#0F172A" />
                ) : (
                  <View style={styles.shutterInner} />
                )}
              </Pressable>
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0F172A',
  },
  headerBtn: { padding: 4 },
  headerTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  permissionBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 28,
    gap: 14,
  },
  permissionTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '700' },
  permissionText: {
    color: '#CBD5E1',
    fontSize: 14,
    textAlign: 'center',
  },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  cameraWrap: { flex: 1 },
  camera: { flex: 1 },
  shutterBar: {
    position: 'absolute',
    bottom: 28,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  shutterOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(255,255,255,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  previewWrap: { flex: 1, backgroundColor: '#000000' },
  previewImage: { flex: 1 },
  previewActions: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    backgroundColor: '#0F172A',
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  retakeBtn: { backgroundColor: '#334155' },
  retakeText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  useBtn: { backgroundColor: '#059669' },
  useText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
