import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { supabase } from '@/lib/supabase';
import { saviService, SaviReply } from '@/services/saviService';

/**
 * Savi full voice loop:
 *   mic → record → Whisper STT (savi-stt) → chat (savi-chat) → Rumik/OpenAI TTS (savi-tts) → playback
 *
 * Stateless. Call startListening, then stopAndRespond — it returns the
 * transcript, Savi's reply, and plays the audio response.
 */

let activeRecording: Audio.Recording | null = null;
let activeSound: Audio.Sound | null = null;

async function ensurePermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return true;
  const perm = await Audio.requestPermissionsAsync();
  return perm.status === 'granted';
}

export const saviVoiceLoop = {
  async startListening(): Promise<void> {
    if (activeRecording) return;
    const ok = await ensurePermissions();
    if (!ok) throw new Error('Microphone permission denied');

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
      shouldDuckAndroid: true,
    });

    // Whisper needs ~16kHz mono. Smaller files = much faster upload on mobile.
    const { recording } = await Audio.Recording.createAsync({
      android: {
        extension: '.m4a',
        outputFormat: Audio.AndroidOutputFormat.MPEG_4,
        audioEncoder: Audio.AndroidAudioEncoder.AAC,
        sampleRate: 16000,
        numberOfChannels: 1,
        bitRate: 32000,
      },
      ios: {
        extension: '.m4a',
        audioQuality: Audio.IOSAudioQuality.MEDIUM,
        outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
        sampleRate: 16000,
        numberOfChannels: 1,
        bitRate: 32000,
        linearPCMBitDepth: 16,
        linearPCMIsBigEndian: false,
        linearPCMIsFloat: false,
      },
      web: {
        mimeType: 'audio/webm',
        bitsPerSecond: 32000,
      },
    });
    activeRecording = recording;
  },

  async cancel(): Promise<void> {
    if (activeRecording) {
      try { await activeRecording.stopAndUnloadAsync(); } catch { /* ignore */ }
      activeRecording = null;
    }
    if (activeSound) {
      try { await activeSound.stopAsync(); } catch { /* ignore */ }
      try { await activeSound.unloadAsync(); } catch { /* ignore */ }
      activeSound = null;
    }
  },

  /** Transcribe only — returns the heard text so the UI can show it fast. */
  async stopAndTranscribe(): Promise<string> {
    if (!activeRecording) throw new Error('Not recording');
    const rec = activeRecording;
    activeRecording = null;

    await rec.stopAndUnloadAsync();
    const uri = rec.getURI();
    if (!uri) throw new Error('No recording URI');

    const audioB64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });

    const { data: sttData, error: sttErr } = await supabase.functions.invoke('savi-stt', {
      body: { audio_base64: audioB64, mime: 'audio/m4a' },
    });
    if (sttErr) throw sttErr;
    const transcript = String(sttData?.text ?? '').trim();
    if (!transcript) throw new Error('Could not hear anything — try again?');
    return transcript;
  },

  /** Send the transcribed text to Savi and fire TTS in the background. */
  async respondTo(transcript: string, conversationId: string | null): Promise<SaviReply> {
    const reply = await saviService.sendMessage(transcript, conversationId);
    saviVoiceLoop.speak(reply.reply).catch((err) => {
      console.warn('Savi TTS failed, reply shown as text only', err);
    });
    return reply;
  },

  /** Legacy combined call — kept for compatibility. */
  async stopAndRespond(conversationId: string | null): Promise<{
    transcript: string;
    reply: SaviReply;
  }> {
    const transcript = await saviVoiceLoop.stopAndTranscribe();
    const reply = await saviVoiceLoop.respondTo(transcript, conversationId);
    return { transcript, reply };
  },

  async speak(text: string): Promise<void> {
    if (!text?.trim()) return;
    const { data, error } = await supabase.functions.invoke('savi-tts', {
      body: { text, voice: 'muga' },
    });
    if (error) throw error;
    const b64 = data?.audio_base64;
    const mime = data?.mime ?? 'audio/mpeg';
    if (!b64) throw new Error('No audio from TTS');

    const ext = mime.includes('mpeg') || mime.includes('mp3') ? 'mp3' : mime.includes('wav') ? 'wav' : 'm4a';
    const fileUri = `${FileSystem.cacheDirectory}savi-reply-${Date.now()}.${ext}`;
    await FileSystem.writeAsStringAsync(fileUri, b64, { encoding: FileSystem.EncodingType.Base64 });

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });

    if (activeSound) {
      try { await activeSound.unloadAsync(); } catch { /* ignore */ }
      activeSound = null;
    }

    const { sound } = await Audio.Sound.createAsync(
      { uri: fileUri },
      { shouldPlay: true },
    );
    activeSound = sound;
    sound.setOnPlaybackStatusUpdate(async (status) => {
      if (status.isLoaded && status.didJustFinish) {
        try { await sound.unloadAsync(); } catch { /* ignore */ }
        if (activeSound === sound) activeSound = null;
      }
    });
  },
};
