import { useLocalSearchParams, useRouter } from 'expo-router';
import type * as React from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
let SaviSphere3D: React.ComponentType<{ status: any; size?: number }> | null = null;
let SPHERE_LOAD_ERROR: string | null = null;
try {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  SaviSphere3D = require('@/components/ai/SaviSphere3D').default;
} catch (e: any) {
  SPHERE_LOAD_ERROR = String(e?.message || e || 'unknown');
  SaviSphere3D = null;
}
import {
  Camera as CameraIcon,
  Keyboard as KeyboardIcon,
  Mic,
  Send,
  Settings as SettingsIcon,
  Square,
  X,
} from 'lucide-react-native';

import { colors, fontFamily } from '@/constants/theme';
import { saviService } from '@/services/saviService';
import { saviVoiceLoop } from '@/services/saviVoiceLoop';

type SaviStatus = 'listening' | 'thinking' | 'speaking' | 'idle';

export default function SaviVoiceScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const [status, setStatus] = useState<SaviStatus>('idle');
  const autoStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [transcript, setTranscript] = useState<string>('Namaste. I am Savi. Tap the mic and tell me what we are solving today.');
  const [reply, setReply] = useState<string>('');
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [draft, setDraft] = useState('');
  const [conversationId, setConversationId] = useState<string | null>(null);

  const pulse = useRef(new Animated.Value(0)).current;
  const dot = useRef(new Animated.Value(0)).current;

  const sendMessage = async (text: string) => {
    const message = text.trim();
    if (!message) return;
    setTranscript(message);
    setDraft('');
    setShowKeyboard(false);
    setStatus('thinking');
    try {
      const res = await saviService.sendMessage(message, conversationId);
      setConversationId(res.conversation_id);
      setReply(res.reply);
      setStatus('speaking');
      saviVoiceLoop.speak(res.reply).catch(() => { /* spoken reply optional */ });
    } catch (err: any) {
      setReply(
        err?.message?.includes('OPENAI_API_KEY')
          ? 'Savi is almost ready — the OpenAI key still needs to be added on Supabase.'
          : 'Sorry, I could not reach the network just now. Try again?',
      );
      setStatus('idle');
    }
  };

  const stopAndSend = async () => {
    if (autoStopRef.current) {
      clearTimeout(autoStopRef.current);
      autoStopRef.current = null;
    }
    setStatus('thinking');
    setReply('');
    try {
      // 1. Show the transcript the moment Whisper returns (~2-4s)
      const heard = await saviVoiceLoop.stopAndTranscribe();
      setTranscript(heard);
      // 2. Then ask Savi for a reply (~3-5s more)
      const r = await saviVoiceLoop.respondTo(heard, conversationId);
      setConversationId(r.conversation_id);
      setReply(r.reply);
      setStatus('speaking');
    } catch (err: any) {
      const msg = err?.message || JSON.stringify(err) || 'Could not process that';
      setReply(`[error] ${msg}`);
      setStatus('idle');
    }
  };

  const toggleMic = async () => {
    if (status === 'listening') {
      await stopAndSend();
      return;
    }
    // Start listening
    try {
      await saviVoiceLoop.startListening();
      setReply('');
      setTranscript('Listening…');
      setStatus('listening');
      // Safety: auto-stop after 20s so we never get stuck.
      autoStopRef.current = setTimeout(() => {
        stopAndSend().catch(() => {});
      }, 20000);
    } catch (err: any) {
      const msg = err?.message || JSON.stringify(err) || 'Unknown error';
      setReply(`[mic error] ${msg}`);
    }
  };

  useEffect(() => {
    return () => { saviVoiceLoop.cancel().catch(() => {}); };
  }, []);

  // If the home screen passed a typed question, send it right away.
  useEffect(() => {
    const q = typeof params.q === 'string' ? params.q.trim() : '';
    if (q) sendMessage(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    ).start();
    Animated.loop(
      Animated.sequence([
        Animated.timing(dot, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(dot, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ]),
    ).start();
  }, [dot, pulse]);

  const micScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const micGlowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.75] });
  const thinkingDotOpacity = dot.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] });

  const statusLabel =
    status === 'listening' ? 'Savi • Listening'
    : status === 'thinking' ? 'Savi • Thinking'
    : status === 'speaking' ? 'Savi • Speaking'
    : 'Savi • Ready';

  return (
    <View style={styles.root}>
      {/* Background atmospheric gradient */}
      <LinearGradient
        colors={[colors.bg_primary, colors.bg_secondary, colors.bg_primary]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />

      {/* Native Three.js sphere — falls back to radial glow until dev client is rebuilt */}
      <View style={styles.sphereWrap} pointerEvents="none">
        {SaviSphere3D ? (
          <SaviSphere3D status={status} size={340} />
        ) : (
          <View style={{ width: 340, height: 340, alignItems: 'center', justifyContent: 'center' }}>
            <LinearGradient
              colors={['rgba(52,211,153,0.35)', 'rgba(4,92,0,0.15)', 'transparent']}
              style={{ position: 'absolute', width: 340, height: 340, borderRadius: 999 }}
            />
            <Text style={{ color: colors.accent_green_glow, fontFamily: fontFamily.regular, fontSize: 10, textAlign: 'center', paddingHorizontal: 20 }}>
              {SPHERE_LOAD_ERROR
                ? `sphere load error:\n${SPHERE_LOAD_ERROR.slice(0, 220)}`
                : 'Rebuild dev client to load 3D sphere'}
            </Text>
          </View>
        )}
      </View>

      {/* Edge glow ring */}
      <View pointerEvents="none" style={styles.edgeGlow} />

      <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
        {/* ── Top bar ────────────────────────────────────────────── */}
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            style={({ pressed }) => [styles.iconChip, pressed && styles.iconChipPressed]}
          >
            <X size={18} color={colors.text_primary} strokeWidth={2} />
          </Pressable>

          <View style={styles.statusPill}>
            <View style={[styles.statusDot, status !== 'idle' && styles.statusDotActive]} />
            <Text style={styles.statusPillText}>{statusLabel}</Text>
          </View>

          <Pressable
            onPress={() => { /* settings placeholder */ }}
            hitSlop={12}
            style={({ pressed }) => [styles.iconChip, pressed && styles.iconChipPressed]}
          >
            <SettingsIcon size={18} color={colors.text_primary} strokeWidth={2} />
          </Pressable>
        </View>

        {/* ── Mantra chip ────────────────────────────────────────── */}
        <View style={styles.mantraRow}>
          <View style={styles.mantraChip}>
            <Text style={styles.mantraText}>STOP THINKING I, START THINKING WE!</Text>
          </View>
        </View>

        {/* ── Center spacer to let sphere breathe ────────────────── */}
        <View style={styles.center} />

        {/* ── Transcript + Savi reply ────────────────────────────── */}
        <View style={styles.transcriptBlock}>
          <Text style={styles.transcript} numberOfLines={3}>
            "{transcript}"
          </Text>
          {status === 'thinking' ? (
            <View style={styles.thinkingRow}>
              <Animated.View style={[styles.thinkingDot, { opacity: thinkingDotOpacity }]} />
              <Text style={styles.thinkingText}>Searching the Grid…</Text>
            </View>
          ) : reply ? (
            <Text style={styles.replyText} numberOfLines={6}>{reply}</Text>
          ) : null}
        </View>

        {/* ── Keyboard input ─────────────────────────────────────── */}
        {showKeyboard && (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.inputRow}
          >
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Ask Savi anything…"
              placeholderTextColor={colors.text_muted}
              style={styles.input}
              multiline
              autoFocus
              onSubmitEditing={() => sendMessage(draft)}
              returnKeyType="send"
            />
            <Pressable
              style={styles.sendBtn}
              onPress={() => sendMessage(draft)}
              disabled={!draft.trim()}
            >
              <Send size={18} color={colors.bg_primary} strokeWidth={2.5} />
            </Pressable>
          </KeyboardAvoidingView>
        )}

        {/* ── Bottom dock ────────────────────────────────────────── */}
        <View style={styles.dock}>
          <Pressable
            style={({ pressed }) => [styles.dockIconBtn, pressed && styles.dockIconBtnPressed]}
            onPress={() => { /* camera placeholder */ }}
          >
            <CameraIcon size={22} color={colors.text_secondary} strokeWidth={1.75} />
          </Pressable>

          <View style={{ alignItems: 'center' }}>
            {status === 'listening' && (
              <Text style={styles.micHint}>TAP TO SEND</Text>
            )}
            <Pressable
              onPress={toggleMic}
              onLongPress={() => setShowKeyboard(true)}
              style={styles.micWrap}
            >
              <Animated.View
                style={[
                  styles.micGlow,
                  { opacity: micGlowOpacity, transform: [{ scale: micScale }] },
                ]}
              />
              <Animated.View style={[styles.micBtn, { transform: [{ scale: micScale }] }]}>
                {status === 'listening' ? (
                  <Square size={26} color={colors.bg_primary} strokeWidth={2.5} fill={colors.bg_primary} />
                ) : (
                  <Mic size={28} color={colors.bg_primary} strokeWidth={2.25} />
                )}
              </Animated.View>
            </Pressable>
          </View>

          <Pressable
            style={({ pressed }) => [styles.dockIconBtn, pressed && styles.dockIconBtnPressed]}
            onPress={() => setShowKeyboard((v) => !v)}
          >
            <KeyboardIcon size={22} color={colors.text_secondary} strokeWidth={1.75} />
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg_primary,
  },
  safe: {
    flex: 1,
    paddingHorizontal: 20,
  },

  // Sphere
  sphereWrap: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  webviewContainer: {
    backgroundColor: 'transparent',
    width: '100%',
    height: '100%',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  edgeGlow: {
    position: 'absolute',
    top: '18%',
    bottom: '22%',
    left: '6%',
    right: '6%',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.08)',
    shadowColor: colors.accent_green_bright,
    shadowOpacity: 0.25,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 0 },
  },

  // Top bar
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'android' ? 8 : 0,
  },
  iconChip: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(13, 57, 52, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(49, 117, 89, 0.35)',
  },
  iconChipPressed: { opacity: 0.6 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(13, 57, 52, 0.65)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 8,
    backgroundColor: colors.text_muted,
  },
  statusDotActive: {
    backgroundColor: colors.accent_green_bright,
    shadowColor: colors.accent_green_bright,
    shadowOpacity: 0.8,
    shadowRadius: 6,
  },
  statusPillText: {
    color: colors.text_primary,
    fontFamily: fontFamily.medium,
    fontSize: 13,
    letterSpacing: 0.3,
  },

  // Mantra
  mantraRow: {
    alignItems: 'center',
    marginTop: 18,
  },
  mantraChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(52, 211, 153, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.22)',
  },
  mantraText: {
    color: colors.accent_green_glow,
    fontFamily: fontFamily.semiBold,
    fontSize: 10.5,
    letterSpacing: 1.4,
  },

  center: { flex: 1 },

  // Transcript block
  transcriptBlock: {
    alignItems: 'center',
    marginBottom: 20,
  },
  transcript: {
    color: colors.text_primary,
    fontFamily: fontFamily.medium,
    fontSize: 20,
    lineHeight: 28,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(13, 57, 52, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(49, 117, 89, 0.35)',
  },
  thinkingDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 8,
    backgroundColor: colors.accent_green_bright,
  },
  thinkingText: {
    color: colors.text_secondary,
    fontFamily: fontFamily.regular,
    fontSize: 12.5,
    letterSpacing: 0.3,
  },
  replyText: {
    marginTop: 14,
    color: colors.accent_green_glow,
    fontFamily: fontFamily.regular,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    paddingHorizontal: 12,
  },

  // Keyboard input
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 24,
    backgroundColor: 'rgba(13, 57, 52, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    marginBottom: 12,
  },
  input: {
    flex: 1,
    color: colors.text_primary,
    fontFamily: fontFamily.regular,
    fontSize: 15,
    maxHeight: 100,
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    backgroundColor: colors.accent_green_bright,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Dock
  dock: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 14,
    marginTop: 8,
  },
  dockIconBtn: {
    width: 52,
    height: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(13, 57, 52, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(49, 117, 89, 0.35)',
  },
  dockIconBtnPressed: { opacity: 0.6 },
  micWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 92,
    height: 92,
  },
  micGlow: {
    position: 'absolute',
    width: 92,
    height: 92,
    borderRadius: 999,
    backgroundColor: colors.accent_green_bright,
    shadowColor: colors.accent_green_bright,
    shadowOpacity: 1,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 0 },
  },
  micBtn: {
    width: 72,
    height: 72,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent_green_bright,
    borderWidth: 2,
    borderColor: colors.accent_green_glow,
  },
  micHint: {
    position: 'absolute',
    top: -22,
    color: colors.accent_green_bright,
    fontFamily: fontFamily.semiBold,
    fontSize: 11,
    letterSpacing: 1.6,
  },
});
