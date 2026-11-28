import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TVFocusGuideView,
  View,
  findNodeHandle,
} from 'react-native';
import { Colors } from '../theme/colors';

interface TVExitConfirmModalProps {
  visible: boolean;
  onCancel: () => void;
  onConfirmExit: () => void;
}

export const TVExitConfirmModal: React.FC<TVExitConfirmModalProps> = ({
  visible,
  onCancel,
  onConfirmExit,
}) => {
  const cancelRef = useRef<View>(null);
  const exitRef = useRef<View>(null);
  const [cancelTag, setCancelTag] = useState<number | undefined>(undefined);
  const [exitTag, setExitTag] = useState<number | undefined>(undefined);

  const updateButtonTags = useCallback(() => {
    if (cancelRef.current) {
      const cTag = findNodeHandle(cancelRef.current) || undefined;
      if (cTag) setCancelTag(cTag);
    }
    if (exitRef.current) {
      const eTag = findNodeHandle(exitRef.current) || undefined;
      if (eTag) setExitTag(eTag);
    }
  }, []);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      updateButtonTags();
      const target = cancelRef.current as any;
      if (target?.requestTVFocus) {
        target.requestTVFocus();
      } else {
        target?.focus?.();
      }
    }, 40);
    return () => clearTimeout(timer);
  }, [updateButtonTags, visible]);

  if (!visible) return null;

  return (
    <View style={styles.backdrop}>
      <TVFocusGuideView
        trapFocusUp={true}
        trapFocusDown={true}
        trapFocusLeft={true}
        trapFocusRight={true}
        style={styles.card}
      >
        <View style={styles.headerRow}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoText}>P</Text>
          </View>
          <Text style={styles.title}>Uygulamadan Çıkılsın mı?</Text>
        </View>

        <Text style={styles.subtitle}>
          PIVOT uygulamasından çıkmak istediğinize emin misiniz?
        </Text>

        <View style={styles.buttonsRow} onLayout={updateButtonTags}>
          <Pressable
            ref={cancelRef}
            focusable={true}
            hasTVPreferredFocus={true}
            android_disableSound={true}
            nextFocusRight={exitTag}
            nextFocusLeft={cancelTag}
            onLayout={updateButtonTags}
            onPress={onCancel}
            style={({ focused }) => [
              styles.button,
              styles.cancelButton,
              focused && styles.cancelButtonFocused,
            ]}
          >
            {({ focused }) => (
              <Text
                style={[
                  styles.buttonText,
                  focused && styles.cancelButtonTextFocused,
                ]}
              >
                İptal
              </Text>
            )}
          </Pressable>

          <Pressable
            ref={exitRef}
            focusable={true}
            android_disableSound={true}
            nextFocusLeft={cancelTag}
            nextFocusRight={exitTag}
            onLayout={updateButtonTags}
            onPress={onConfirmExit}
            style={({ focused }) => [
              styles.button,
              styles.exitButton,
              focused && styles.exitButtonFocused,
            ]}
          >
            {({ focused }) => (
              <Text
                style={[
                  styles.buttonText,
                  focused && styles.exitButtonTextFocused,
                ]}
              >
                Çıkış Yap
              </Text>
            )}
          </Pressable>
        </View>
      </TVFocusGuideView>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
    elevation: 30,
  },
  card: {
    width: 400,
    backgroundColor: '#181A22',
    borderRadius: 14,
    padding: 26,
    borderWidth: 1,
    borderColor: '#2D3242',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  logoBadge: {
    width: 30,
    height: 30,
    borderRadius: 6,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  logoText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '800',
    flex: 1,
  },
  subtitle: {
    color: Colors.textSecondary,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 24,
  },
  buttonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 14,
  },
  button: {
    minWidth: 120,
    height: 44,
    borderRadius: 8,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  cancelButton: {
    backgroundColor: '#252834',
    borderColor: '#3A3F50',
  },
  cancelButtonFocused: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.05 }],
  },
  exitButton: {
    backgroundColor: '#252834',
    borderColor: '#3A3F50',
  },
  exitButtonFocused: {
    backgroundColor: Colors.primary,
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.05 }],
  },
  buttonText: {
    color: '#D4D8E2',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelButtonTextFocused: {
    color: '#111111',
    fontWeight: '800',
  },
  exitButtonTextFocused: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
