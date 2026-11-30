import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Handshake, Link as LinkIcon } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '@/lib/supabase';
import { colors, fontFamily } from '@/constants/theme';
import type { CoreDeal } from '@/types/database';

export default function DealDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [deal, setDeal] = useState<CoreDeal | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (!id) return;
      const { data } = await supabase
        .from('core_deals')
        .select('*')
        .eq('id', String(id))
        .maybeSingle();
      if (data) {
        setDeal(data as CoreDeal);
        const ids = Array.from(new Set([(data as CoreDeal).from_member_id, (data as CoreDeal).to_member_id, (data as CoreDeal).creator_id].filter(Boolean))) as string[];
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
    })();
  }, [id]);

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.accent_green_bright} /></View>;
  if (!deal) return (
    <SafeAreaView style={styles.screen}>
      <HeaderBar />
      <View style={styles.center}><Text style={styles.body}>This Deal has been removed.</Text></View>
    </SafeAreaView>
  );

  const statusText = (deal.status || 'closed').toUpperCase();
  const isWeVysya = deal.deal_type === 'wevysya_deal';
  const fromName = isWeVysya ? 'WeVysya' : (deal.from_member_id ? names[deal.from_member_id] || 'Unknown' : 'Unknown');
  const toName = deal.to_member_id ? names[deal.to_member_id] || 'Unknown' : 'Unknown';
  const amount = Number(deal.amount || 0).toLocaleString('en-IN');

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
          <View style={[styles.statusPill, { borderColor: colors.accent_green_bright }]}>
            <View style={[styles.statusDot, { backgroundColor: colors.accent_green_bright }]} />
            <Text style={[styles.statusText, { color: colors.accent_green_bright }]}>{statusText}</Text>
          </View>

          <Text style={styles.heroSmall}>DEAL</Text>
          <Text style={styles.heroAmount}>₹{amount}</Text>
          <Text style={styles.hero}>{deal.title}</Text>
          <Text style={styles.heroSub}>Credit to {fromName}</Text>

          {deal.description ? (
            <View style={styles.quoteCard}>
              <View style={styles.quoteBar} />
              <Text style={styles.quoteText}>{deal.description}</Text>
            </View>
          ) : null}

          <Text style={styles.sectionHeader}>THE PARTIES</Text>
          <View style={styles.memberGrid}>
            <View style={styles.memberCard}>
              <Text style={styles.memberRole}>FROM</Text>
              <Text style={styles.memberName}>{fromName}</Text>
            </View>
            <View style={styles.memberCard}>
              <Text style={styles.memberRole}>TO</Text>
              <Text style={styles.memberName}>{toName}</Text>
            </View>
          </View>

          <View style={styles.factsCard}>
            <View style={styles.factRow}>
              <Text style={styles.factLabel}>Closed</Text>
              <Text style={styles.factValue}>
                {new Date(deal.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
              </Text>
            </View>
            <View style={styles.factRow}>
              <Text style={styles.factLabel}>Type</Text>
              <Text style={styles.factValue}>{isWeVysya ? 'WeVysya Deal' : 'House Deal'}</Text>
            </View>
            {deal.source_link_id ? (
              <Pressable
                style={styles.factRow}
                onPress={() => router.replace({ pathname: '/link-detail', params: { id: deal.source_link_id! } } as any)}
              >
                <Text style={styles.factLabel}>From</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <LinkIcon size={14} color={colors.accent_green_glow} />
                  <Text style={[styles.factValue, { color: colors.accent_green_glow }]}>View the Link →</Text>
                </View>
              </Pressable>
            ) : null}
          </View>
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
      <Text style={styles.headerTitle}>Deal</Text>
      <View style={styles.headerBtn}><Handshake size={16} color={colors.accent_green_glow} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg_primary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg_primary },
  scroll: { padding: 20, paddingBottom: 60 },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 10,
  },
  headerBtn: {
    width: 40, height: 40, borderRadius: 999,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(13,57,52,0.55)',
    borderWidth: 1, borderColor: 'rgba(49,117,89,0.3)',
  },
  headerTitle: { color: colors.text_secondary, fontFamily: fontFamily.medium, fontSize: 14, letterSpacing: 1.6, textTransform: 'uppercase' },

  statusPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, marginBottom: 14 },
  statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 8 },
  statusText: { fontFamily: fontFamily.semiBold, fontSize: 10.5, letterSpacing: 1.4 },

  heroSmall: { color: colors.text_muted, fontFamily: fontFamily.semiBold, fontSize: 11, letterSpacing: 1.6 },
  heroAmount: {
    marginTop: 2,
    color: colors.accent_green_bright,
    fontFamily: fontFamily.bold,
    fontSize: 42,
    lineHeight: 48,
    letterSpacing: -1,
  },
  hero: { marginTop: 10, color: colors.text_primary, fontFamily: fontFamily.semiBold, fontSize: 22, lineHeight: 28 },
  heroSub: { marginTop: 4, color: colors.accent_green_glow, fontFamily: fontFamily.regular, fontSize: 14 },

  quoteCard: { flexDirection: 'row', marginTop: 20, padding: 16, borderRadius: 18, backgroundColor: 'rgba(13,57,52,0.55)', borderWidth: 1, borderColor: 'rgba(49,117,89,0.35)' },
  quoteBar: { width: 3, borderRadius: 2, backgroundColor: colors.accent_green_bright, marginRight: 14 },
  quoteText: { flex: 1, color: colors.text_secondary, fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22, fontStyle: 'italic' },

  sectionHeader: { marginTop: 24, marginBottom: 10, color: '#A7C4B8', fontFamily: fontFamily.semiBold, fontSize: 10.5, letterSpacing: 1.6 },
  memberGrid: { flexDirection: 'row', gap: 10 },
  memberCard: {
    flex: 1,
    padding: 16, borderRadius: 18,
    backgroundColor: 'rgba(13,57,52,0.55)',
    borderWidth: 1, borderColor: 'rgba(49,117,89,0.35)',
    gap: 6,
  },
  memberRole: { color: colors.text_muted, fontFamily: fontFamily.semiBold, fontSize: 10, letterSpacing: 1.4 },
  memberName: { color: colors.text_primary, fontFamily: fontFamily.semiBold, fontSize: 16 },

  factsCard: { marginTop: 14, borderRadius: 18, backgroundColor: 'rgba(13,57,52,0.4)', borderWidth: 1, borderColor: 'rgba(49,117,89,0.25)', paddingHorizontal: 16, paddingVertical: 4 },
  factRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(49,117,89,0.25)' },
  factLabel: { color: colors.text_muted, fontFamily: fontFamily.medium, fontSize: 12, letterSpacing: 0.6 },
  factValue: { color: colors.text_primary, fontFamily: fontFamily.medium, fontSize: 14 },

  body: { color: colors.text_secondary, fontFamily: fontFamily.regular, fontSize: 14, textAlign: 'center' },
});
