import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Users } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '@/lib/supabase';
import { I2WeService } from '@/services/i2weService';
import { colors, fontFamily } from '@/constants/theme';
import type { CoreI2We } from '@/types/database';

export default function I2WeDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [meeting, setMeeting] = useState<CoreI2We | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const { data } = await supabase
      .from('core_i2we')
      .select('*')
      .eq('id', String(id))
      .maybeSingle();
    if (data) {
      setMeeting(data as CoreI2We);
      const ids = Array.from(new Set([(data as CoreI2We).member_1_id, (data as CoreI2We).member_2_id].filter(Boolean))) as string[];
      if (ids.length) {
        const { data: profiles } = await supabase
          .from('users_profile')
          .select('id, full_name')
          .in('id', ids);
        const m: Record<string, string> = {};
        for (const p of profiles ?? []) if (p.id && p.full_name) m[p.id] = p.full_name;
        setNames(m);
      }
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, [id]);

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.accent_green_bright} /></View>;
  if (!meeting) return (
    <SafeAreaView style={styles.screen}>
      <HeaderBar />
      <View style={styles.center}><Text style={styles.body}>This meeting has been removed.</Text></View>
    </SafeAreaView>
  );

  const date = new Date(meeting.meeting_date);
  const dayStr = date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });
  const timeStr = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  const statusText = (meeting.status || 'scheduled').toUpperCase();
  const statusColor =
    meeting.status === 'completed' ? '#6EE7B7'
    : meeting.status === 'cancelled' ? '#EF4444'
    : colors.accent_green_bright;

  const name1 = meeting.member_1_id ? names[meeting.member_1_id] || 'Member' : 'Member';
  const name2 = meeting.member_2_id ? names[meeting.member_2_id] || 'Member' : 'Member';

  const onMarkComplete = async () => {
    if (busy || meeting.status === 'completed') return;
    setBusy(true);
    try {
      await I2WeService.updateMeetingStatus(meeting.id, 'completed');
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <LinearGradient
        colors={[colors.bg_primary, colors.bg_secondary, colors.bg_primary]}
        locations={[0, 0.5, 1]}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <HeaderBar />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={[styles.statusPill, { borderColor: statusColor }]}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>{statusText}</Text>
          </View>

          <Text style={styles.heroSmall}>i2We MEETING</Text>
          <Text style={styles.hero}>{dayStr}</Text>
          <Text style={styles.heroTime}>{timeStr}</Text>

          <Text style={styles.sectionHeader}>WHO IS MEETING</Text>
          <View style={styles.memberGrid}>
            <View style={styles.memberCard}>
              <Text style={styles.memberRole}>MEMBER</Text>
              <Text style={styles.memberName}>{name1}</Text>
            </View>
            <View style={styles.memberCard}>
              <Text style={styles.memberRole}>MEMBER</Text>
              <Text style={styles.memberName}>{name2}</Text>
            </View>
          </View>

          <Text style={styles.sectionHeader}>NOTES</Text>
          {meeting.notes ? (
            <View style={styles.quoteCard}>
              <View style={styles.quoteBar} />
              <Text style={styles.quoteText}>{meeting.notes}</Text>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.emptyNotes}>
                No notes yet — add a line about what you both discussed, next step, or anything worth remembering.
              </Text>
            </View>
          )}

          {meeting.status !== 'completed' && (
            <Pressable onPress={onMarkComplete} style={[styles.primaryBtn, { marginTop: 24 }, busy && { opacity: 0.5 }]} disabled={busy}>
              <Text style={styles.primaryBtnText}>{busy ? 'Saving…' : 'Mark as Completed'}</Text>
            </Pressable>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function HeaderBar() {
  return (
    <View style={styles.header}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={styles.headerBtn}>
        <ArrowLeft size={20} color={colors.text_primary} />
      </Pressable>
      <Text style={styles.headerTitle}>i2We</Text>
      <View style={styles.headerBtn}><Users size={16} color={colors.accent_green_glow} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg_primary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg_primary },
  scroll: { padding: 20, paddingBottom: 60 },

  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  headerBtn: {
    width: 40, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(13,57,52,0.55)', borderWidth: 1, borderColor: 'rgba(49,117,89,0.3)',
  },
  headerTitle: { color: colors.text_secondary, fontFamily: fontFamily.medium, fontSize: 14, letterSpacing: 1.6, textTransform: 'uppercase' },

  statusPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, marginBottom: 14 },
  statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 8 },
  statusText: { fontFamily: fontFamily.semiBold, fontSize: 10.5, letterSpacing: 1.4 },

  heroSmall: { color: colors.text_muted, fontFamily: fontFamily.semiBold, fontSize: 11, letterSpacing: 1.6 },
  hero: { marginTop: 2, color: colors.text_primary, fontFamily: fontFamily.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.5 },
  heroTime: { color: colors.accent_green_glow, fontFamily: fontFamily.semiBold, fontSize: 18, marginTop: 4 },

  sectionHeader: { marginTop: 24, marginBottom: 10, color: '#A7C4B8', fontFamily: fontFamily.semiBold, fontSize: 10.5, letterSpacing: 1.6 },
  memberGrid: { flexDirection: 'row', gap: 10 },
  memberCard: {
    flex: 1, padding: 16, borderRadius: 18,
    backgroundColor: 'rgba(13,57,52,0.55)',
    borderWidth: 1, borderColor: 'rgba(49,117,89,0.35)',
    gap: 6,
  },
  memberRole: { color: colors.text_muted, fontFamily: fontFamily.semiBold, fontSize: 10, letterSpacing: 1.4 },
  memberName: { color: colors.text_primary, fontFamily: fontFamily.semiBold, fontSize: 16 },

  card: { padding: 16, borderRadius: 18, backgroundColor: 'rgba(13,57,52,0.45)', borderWidth: 1, borderColor: 'rgba(49,117,89,0.3)' },
  emptyNotes: { color: colors.text_muted, fontFamily: fontFamily.regular, fontSize: 14, lineHeight: 20, fontStyle: 'italic' },

  quoteCard: { flexDirection: 'row', padding: 16, borderRadius: 18, backgroundColor: 'rgba(13,57,52,0.55)', borderWidth: 1, borderColor: 'rgba(49,117,89,0.35)' },
  quoteBar: { width: 3, borderRadius: 2, backgroundColor: colors.accent_green_bright, marginRight: 14 },
  quoteText: { flex: 1, color: colors.text_secondary, fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22 },

  primaryBtn: {
    height: 52, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accent_green_bright,
    shadowColor: colors.accent_green_bright, shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 0 },
  },
  primaryBtnText: { color: colors.bg_primary, fontFamily: fontFamily.bold, fontSize: 15 },

  body: { color: colors.text_secondary, fontFamily: fontFamily.regular, fontSize: 14, textAlign: 'center' },
});
