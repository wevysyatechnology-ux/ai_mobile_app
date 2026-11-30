import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Mail, Phone, Sparkles, User } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { LinksService } from '@/services/linksService';
import { colors, fontFamily } from '@/constants/theme';
import type { CoreLink } from '@/types/database';

interface Row {
  label: string;
  value: string;
  valueColor?: string;
}

export default function LinkDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { user } = useAuth();
  const [link, setLink] = useState<CoreLink | null>(null);
  const [giver, setGiver] = useState<string>('Unknown');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const { data } = await supabase
      .from('core_links')
      .select('*')
      .eq('id', String(id))
      .maybeSingle();
    if (data) {
      setLink(data as CoreLink);
      const giverId = (data as CoreLink).from_user_id;
      if (giverId) {
        const { data: profile } = await supabase
          .from('users_profile')
          .select('full_name')
          .eq('id', giverId)
          .maybeSingle();
        setGiver(profile?.full_name || 'A member');
      }
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, [id]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent_green_bright} />
      </View>
    );
  }
  if (!link) {
    return (
      <SafeAreaView style={styles.screen}>
        <HeaderBar />
        <View style={styles.center}>
          <Text style={styles.body}>This Link has been removed.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isReceiver = link.to_user_id === user?.id;
  const statusText =
    link.status === 'converted' ? 'CONVERTED TO A DEAL'
    : link.status === 'closed' ? 'CLOSED'
    : isReceiver ? 'RECEIVED' : 'GIVEN';
  const statusColor =
    link.status === 'converted' ? '#6EE7B7'
    : link.status === 'closed' ? '#A7C4B8'
    : colors.accent_green_bright;

  const facts: Row[] = [
    { label: 'Urgency', value: `${link.urgency} of 10` },
    {
      label: 'Shared',
      value: `${new Date(link.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`,
    },
  ];

  const onApplyAsDeal = () => {
    router.replace({
      pathname: '/deals-form',
      params: {
        source_link_id: link.id,
        title: link.title,
        description: link.description || '',
        from_member_id: link.from_user_id,
      },
    } as any);
  };

  const onMarkConverted = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await LinksService.convertLinkToDeal(link);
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
          {/* Status pill */}
          <View style={[styles.statusPill, { borderColor: statusColor }]}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>{statusText}</Text>
          </View>

          {/* Hero */}
          <Text style={styles.hero}>{link.title}</Text>
          <Text style={styles.heroSub}>
            {isReceiver ? `Shared by ${giver}` : `You shared with ${giver}`}
          </Text>

          {/* Description quote card */}
          {link.description ? (
            <View style={styles.quoteCard}>
              <View style={styles.quoteBar} />
              <Text style={styles.quoteText}>{link.description}</Text>
            </View>
          ) : null}

          {/* Contact card */}
          <Text style={styles.sectionHeader}>WHO TO CONTACT</Text>
          <View style={styles.card}>
            <View style={styles.contactRow}>
              <View style={styles.contactIconWrap}><User size={16} color={colors.accent_green_glow} /></View>
              <Text style={styles.contactName}>{link.contact_name}</Text>
            </View>
            {link.contact_phone ? (
              <Pressable onPress={() => Linking.openURL(`tel:${link.contact_phone}`)} style={styles.contactRow}>
                <View style={styles.contactIconWrap}><Phone size={16} color={colors.accent_green_glow} /></View>
                <Text style={styles.contactValue}>{link.contact_phone}</Text>
                <View style={styles.quickAction}><Text style={styles.quickActionText}>Call</Text></View>
              </Pressable>
            ) : null}
            {link.contact_email ? (
              <Pressable onPress={() => Linking.openURL(`mailto:${link.contact_email}`)} style={styles.contactRow}>
                <View style={styles.contactIconWrap}><Mail size={16} color={colors.accent_green_glow} /></View>
                <Text style={styles.contactValue}>{link.contact_email}</Text>
                <View style={styles.quickAction}><Text style={styles.quickActionText}>Mail</Text></View>
              </Pressable>
            ) : null}
          </View>

          {/* Facts */}
          <View style={styles.factsCard}>
            {facts.map((f) => (
              <View key={f.label} style={styles.factRow}>
                <Text style={styles.factLabel}>{f.label}</Text>
                <Text style={[styles.factValue, f.valueColor ? { color: f.valueColor } : undefined]}>
                  {f.value}
                </Text>
              </View>
            ))}
          </View>

          {/* CTAs */}
          {isReceiver && link.status !== 'converted' && link.status !== 'closed' && (
            <View style={{ marginTop: 24, gap: 10 }}>
              <Pressable onPress={onApplyAsDeal} style={styles.primaryBtn}>
                <Sparkles size={18} color={colors.bg_primary} />
                <Text style={styles.primaryBtnText}>Apply as Deal</Text>
              </Pressable>
              <Pressable onPress={onMarkConverted} style={[styles.ghostBtn, busy && { opacity: 0.5 }]} disabled={busy}>
                <Text style={styles.ghostBtnText}>{busy ? 'Marking…' : 'Mark as Converted'}</Text>
              </Pressable>
            </View>
          )}

          {link.status === 'converted' && link.closed_as_deal_id && (
            <Pressable
              onPress={() => router.replace({ pathname: '/deal-detail', params: { id: link.closed_as_deal_id! } } as any)}
              style={[styles.primaryBtn, { marginTop: 24 }]}
            >
              <Text style={styles.primaryBtnText}>View the Deal →</Text>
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
      <Text style={styles.headerTitle}>Link</Text>
      <View style={styles.headerBtn} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg_primary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg_primary },
  scroll: { padding: 20, paddingBottom: 60 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  headerBtn: {
    width: 40, height: 40, borderRadius: 999,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(13,57,52,0.55)',
    borderWidth: 1, borderColor: 'rgba(49,117,89,0.3)',
  },
  headerTitle: {
    color: colors.text_secondary,
    fontFamily: fontFamily.medium,
    fontSize: 14,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },

  statusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 999, borderWidth: 1,
    marginBottom: 14,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3, marginRight: 8 },
  statusText: { fontFamily: fontFamily.semiBold, fontSize: 10.5, letterSpacing: 1.4 },

  hero: {
    color: colors.text_primary,
    fontFamily: fontFamily.bold,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.5,
  },
  heroSub: {
    marginTop: 6,
    color: colors.accent_green_glow,
    fontFamily: fontFamily.regular,
    fontSize: 14,
  },

  quoteCard: {
    flexDirection: 'row',
    marginTop: 20,
    padding: 16,
    borderRadius: 18,
    backgroundColor: 'rgba(13,57,52,0.55)',
    borderWidth: 1, borderColor: 'rgba(49,117,89,0.35)',
  },
  quoteBar: { width: 3, borderRadius: 2, backgroundColor: colors.accent_green_bright, marginRight: 14 },
  quoteText: {
    flex: 1,
    color: colors.text_secondary,
    fontFamily: fontFamily.regular,
    fontSize: 15,
    lineHeight: 22,
    fontStyle: 'italic',
  },

  sectionHeader: {
    marginTop: 24, marginBottom: 10,
    color: '#A7C4B8',
    fontFamily: fontFamily.semiBold,
    fontSize: 10.5,
    letterSpacing: 1.6,
  },
  card: {
    borderRadius: 18,
    backgroundColor: 'rgba(13,57,52,0.55)',
    borderWidth: 1, borderColor: 'rgba(49,117,89,0.35)',
    padding: 16,
    gap: 12,
  },
  contactRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  contactIconWrap: {
    width: 32, height: 32, borderRadius: 999,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(52,211,153,0.15)',
  },
  contactName: { color: colors.text_primary, fontFamily: fontFamily.medium, fontSize: 15, flex: 1 },
  contactValue: { color: colors.text_secondary, fontFamily: fontFamily.regular, fontSize: 14, flex: 1 },
  quickAction: {
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999,
    backgroundColor: colors.accent_green_bright,
  },
  quickActionText: { color: colors.bg_primary, fontFamily: fontFamily.semiBold, fontSize: 12 },

  factsCard: {
    marginTop: 14,
    borderRadius: 18,
    backgroundColor: 'rgba(13,57,52,0.4)',
    borderWidth: 1, borderColor: 'rgba(49,117,89,0.25)',
    paddingHorizontal: 16, paddingVertical: 4,
  },
  factRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(49,117,89,0.25)',
  },
  factLabel: { color: colors.text_muted, fontFamily: fontFamily.medium, fontSize: 12, letterSpacing: 0.6 },
  factValue: { color: colors.text_primary, fontFamily: fontFamily.medium, fontSize: 14 },

  primaryBtn: {
    flexDirection: 'row', gap: 8,
    height: 52, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.accent_green_bright,
    shadowColor: colors.accent_green_bright,
    shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 0 },
  },
  primaryBtnText: { color: colors.bg_primary, fontFamily: fontFamily.bold, fontSize: 15 },
  ghostBtn: {
    height: 48, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(13,57,52,0.5)',
    borderWidth: 1, borderColor: 'rgba(52,211,153,0.5)',
  },
  ghostBtnText: { color: colors.accent_green_glow, fontFamily: fontFamily.semiBold, fontSize: 14 },

  body: { color: colors.text_secondary, fontFamily: fontFamily.regular, fontSize: 14, textAlign: 'center' },
});
