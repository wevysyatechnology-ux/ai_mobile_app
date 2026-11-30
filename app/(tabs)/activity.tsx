import { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { router } from 'expo-router';
import { Link as LinkIcon, Handshake, Users, Sparkles, ChevronRight } from 'lucide-react-native';
import { colors, spacing, borderRadius, fontSize } from '@/constants/theme';
import AIEmptyState from '@/components/shared/AIEmptyState';
import FloatingLogo from '@/components/shared/FloatingLogo';
import { LinksService } from '@/services/linksService';
import { DealsService } from '@/services/dealsService';
import { I2WeService } from '@/services/i2weService';
import { CoreDeal, CoreI2We, CoreLink } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { formatDistanceToNow } from 'date-fns';
import { supabase } from '@/lib/supabase';

type LinkFilter = 'received' | 'given';

interface AISuggestionItem {
  id: string;
  title: string;
  summary: string;
  detail: string;
}

import { formatLabel } from '@/utils/formatLabel';
import DevelopedByFooter from '@/components/shared/DevelopedByFooter';
export default function Activity() {
  const { userId } = useAuth();
  const [isLoading, setIsLoading] = useState(true);

  const [links, setLinks] = useState<CoreLink[]>([]);
  const [deals, setDeals] = useState<CoreDeal[]>([]);
  const [meetings, setMeetings] = useState<CoreI2We[]>([]);
  const [memberNames, setMemberNames] = useState<Record<string, string>>({});

  const [linkFilter, setLinkFilter] = useState<LinkFilter>('received');
  const [expandedLinks, setExpandedLinks] = useState<Record<string, boolean>>({});
  const [expandedDeals, setExpandedDeals] = useState<Record<string, boolean>>({});
  const [expandedMeetings, setExpandedMeetings] = useState<Record<string, boolean>>({});
  const [expandedSuggestions, setExpandedSuggestions] = useState<Record<string, boolean>>({});
  const [expandedSections, setExpandedSections] = useState({
    links: false,
    deals: false,
    meetings: false,
    suggestions: false,
  });

  useEffect(() => {
    const loadActivityData = async () => {
      setIsLoading(true);
      try {
        const [myLinks, myDeals, myMeetings] = await Promise.all([
          LinksService.getMyLinks().catch(() => []),
          DealsService.getMyDeals().catch(() => []),
          I2WeService.getMyMeetings().catch(() => []),
        ]);

        setLinks(myLinks);
        setDeals(myDeals);
        setMeetings(myMeetings);

        const meetingMemberIds = Array.from(
          new Set(
            myMeetings
              .flatMap((meeting) => [meeting.member_1_id, meeting.member_2_id])
              .filter((id): id is string => !!id)
          )
        );

        const dealMemberIds = Array.from(
          new Set(
            myDeals
              .flatMap((deal) => [deal.from_member_id, deal.to_member_id, deal.creator_id])
              .filter((id): id is string => !!id)
          )
        );

        const linkUserIds = Array.from(
          new Set(
            myLinks
              .flatMap((link) => [link.from_user_id, link.to_user_id])
              .filter((id): id is string => !!id)
          )
        );

        const profileIdsToLoad = Array.from(new Set([...meetingMemberIds, ...dealMemberIds, ...linkUserIds]));
        if (profileIdsToLoad.length > 0) {
          const combinedNameMap: Record<string, string> = {};

          // First try direct profile lookup (works for current user and when RLS allows).
          const { data: profileRows, error } = await supabase
            .from('profiles')
            .select('id, full_name')
            .in('id', profileIdsToLoad);

          if (!error && profileRows) {
            for (const row of profileRows) {
              if (row.id && row.full_name) {
                combinedNameMap[row.id] = row.full_name;
              }
            }
          }

          // Fallback to secure house-members RPC for IDs hidden by profile RLS.
          const unresolvedIds = profileIdsToLoad.filter((id): id is string => !!id && !combinedNameMap[id]);
          if (unresolvedIds.length > 0) {
            const houses = await LinksService.getUserHouses().catch(() => []);
            for (const house of houses) {
              const members = await LinksService.getHouseMembers(house.id).catch(() => []);
              for (const member of members) {
                if (member.id && member.full_name) {
                  combinedNameMap[member.id] = member.full_name;
                }
              }
            }
          }

          setMemberNames(combinedNameMap);
        } else {
          setMemberNames({});
        }
      } finally {
        setIsLoading(false);
      }
    };

    loadActivityData();
  }, []);

  const filteredLinks = useMemo(() => {
    if (!userId) return links;

    if (linkFilter === 'received') {
      return links.filter((link) => link.to_user_id === userId);
    }

    return links.filter((link) => link.from_user_id === userId);
  }, [links, linkFilter, userId]);

  const aiSuggestions = useMemo<AISuggestionItem[]>(() => {
    const suggestions: AISuggestionItem[] = [];

    const openCount = links.filter((link) => link.status === 'open').length;
    if (openCount > 0) {
      suggestions.push({
        id: 'ai-links-followup',
        title: 'Close the loop on open links',
        summary: `${openCount} ${openCount === 1 ? 'link is' : 'links are'} still waiting on you`,
        detail: `You have ${openCount} open link${openCount === 1 ? '' : 's'}. A quick follow-up today keeps the goodwill flowing both ways, na?`,
      });
    }

    if (deals.length > 0) {
      suggestions.push({
        id: 'ai-deal-progress',
        title: 'Keep your deals up to date',
        summary: `${deals.length} ${deals.length === 1 ? 'deal' : 'deals'} on record`,
        detail: `You have ${deals.length} deal${deals.length === 1 ? '' : 's'} logged. Mark the ones that closed so your trail stays clean — the WE loves a settled ledger.`,
      });
    }

    const scheduled = meetings.filter((meeting) => meeting.status === 'scheduled').length;
    if (scheduled > 0) {
      suggestions.push({
        id: 'ai-meeting-prep',
        title: 'Prep for your upcoming i2We',
        summary: `${scheduled} meeting${scheduled === 1 ? '' : 's'} coming up`,
        detail: `${scheduled} i2We ${scheduled === 1 ? 'meeting is' : 'meetings are'} on the calendar. A few notes beforehand will save you a lot after.`,
      });
    }

    return suggestions.slice(0, 5);
  }, [links, deals, meetings]);

  const toggleExpanded = (
    id: string,
    setter: React.Dispatch<React.SetStateAction<Record<string, boolean>>>
  ) => {
    setter((previous) => ({
      ...previous,
      [id]: !previous[id],
    }));
  };

  const formatTimestamp = (value: string) => {
    try {
      return formatDistanceToNow(new Date(value), { addSuffix: true });
    } catch {
      return value;
    }
  };

  const toggleSection = (section: 'links' | 'deals' | 'meetings' | 'suggestions') => {
    setExpandedSections((previous) => ({
      ...previous,
      [section]: !previous[section],
    }));
  };

  const getMemberName = (memberId: string) => {
    return memberNames[memberId] || 'Member';
  };

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        <View style={styles.headerContainer}>
          <FloatingLogo size="medium" />
          <Text style={styles.header}>Activity</Text>
          <Text style={styles.headerSubtitle}>
            Your work with the community — all in one place.
          </Text>
        </View>

        {!isLoading && (
          <View style={styles.statsRow}>
            <View style={styles.statChip}>
              <Text style={styles.statNumber}>{links.length}</Text>
              <Text style={styles.statLabel}>Links</Text>
            </View>
            <View style={styles.statChip}>
              <Text style={styles.statNumber}>{deals.length}</Text>
              <Text style={styles.statLabel}>Deals</Text>
            </View>
            <View style={styles.statChip}>
              <Text style={styles.statNumber}>{meetings.length}</Text>
              <Text style={styles.statLabel}>i2We</Text>
            </View>
          </View>
        )}

        {isLoading ? (
          <AIEmptyState message="Gathering your activity, one moment…" />
        ) : (
          <>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => toggleSection('links')}
              style={styles.sectionCard}
            >
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionLeft}>
                  <View style={[styles.sectionIcon, { backgroundColor: 'rgba(52,211,153,0.15)' }]}>
                    <LinkIcon size={18} color={colors.accent_green_bright} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>Your links</Text>
                    <Text style={styles.sectionPreview}>
                      {links.length > 0
                        ? `${links.filter((l) => l.to_user_id === userId).length} received · ${links.filter((l) => l.from_user_id === userId).length} given`
                        : 'No links yet — pass the first one on'}
                    </Text>
                  </View>
                </View>
                <ChevronRight
                  size={18}
                  color={colors.text_muted}
                  style={{ transform: [{ rotate: expandedSections.links ? '90deg' : '0deg' }] }}
                />
              </View>

              {expandedSections.links && (
                <>
                  <View style={styles.filterRow}>
                    <TouchableOpacity
                      style={[
                        styles.filterButton,
                        linkFilter === 'received' && styles.filterButtonActive,
                      ]}
                      onPress={() => setLinkFilter('received')}>
                      <Text
                        style={[
                          styles.filterText,
                          linkFilter === 'received' && styles.filterTextActive,
                        ]}>
                        Received by me
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.filterButton,
                        linkFilter === 'given' && styles.filterButtonActive,
                      ]}
                      onPress={() => setLinkFilter('given')}>
                      <Text
                        style={[
                          styles.filterText,
                          linkFilter === 'given' && styles.filterTextActive,
                        ]}>
                        Given by me
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {filteredLinks.length === 0 ? (
                    <Text style={styles.emptyText}>Nothing here under this filter — try the other tab.</Text>
                  ) : (
                    filteredLinks.map((link) => (
                      <TouchableOpacity
                        key={link.id}
                        style={styles.detailCard}
                        onPress={() => router.push({ pathname: '/link-detail', params: { id: link.id } } as any)}
                        activeOpacity={0.8}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                          <Text style={[styles.itemTitle, { flex: 1 }]}>{link.title}</Text>
                          {link.status === 'converted' && (
                            <View style={{
                              paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999,
                              backgroundColor: 'rgba(52,211,153,0.18)',
                              borderWidth: 1, borderColor: 'rgba(52,211,153,0.5)',
                            }}>
                              <Text style={{ color: '#6EE7B7', fontSize: 10, fontWeight: '700', letterSpacing: 0.8 }}>CONVERTED</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.itemSubText}>{link.contact_name}</Text>
                        <Text style={styles.itemMeta}>{formatTimestamp(link.created_at)}</Text>

                        {linkFilter === 'received' ? (
                          <Text style={styles.detailLine}>
                            From: {memberNames[link.from_user_id] || 'Unknown'}
                          </Text>
                        ) : (
                          <Text style={styles.detailLine}>
                            To: {memberNames[link.to_user_id] || 'Unknown'}
                          </Text>
                        )}

                        {expandedLinks[link.id] && (
                          <View style={styles.detailContent}>
                            <Text style={styles.detailLine}>
                              Status: {link.status === 'converted' ? 'Converted to a Deal' : formatLabel(link.status)}
                            </Text>
                            <Text style={styles.detailLine}>Urgency: {link.urgency}/10</Text>
                            <Text style={styles.detailLine}>Phone: {link.contact_phone}</Text>
                            <Text style={styles.detailLine}>
                              Email: {link.contact_email || 'Not provided'}
                            </Text>
                            <Text style={styles.detailLine}>
                              Description: {link.description || 'No description'}
                            </Text>
                          </View>
                        )}

                        <TouchableOpacity
                          style={styles.viewMoreButton}
                          onPress={(e) => { e.stopPropagation(); toggleExpanded(link.id, setExpandedLinks); }}>
                          <Text style={styles.viewMoreText}>
                            {expandedLinks[link.id] ? 'View less' : 'View more'}
                          </Text>
                        </TouchableOpacity>
                      </TouchableOpacity>
                    ))
                  )}
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => toggleSection('deals')}
              style={styles.sectionCard}
            >
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionLeft}>
                  <View style={[styles.sectionIcon, { backgroundColor: 'rgba(110,231,183,0.15)' }]}>
                    <Handshake size={18} color={colors.accent_green_glow} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>Deals closed</Text>
                    <Text style={styles.sectionPreview}>
                      {deals.length > 0
                        ? `${deals.length} ${deals.length === 1 ? 'deal' : 'deals'} on record · total ₹${deals.reduce((s, d) => s + (Number(d.amount) || 0), 0).toLocaleString('en-IN')}`
                        : 'No deals logged yet'}
                    </Text>
                  </View>
                </View>
                <ChevronRight
                  size={18}
                  color={colors.text_muted}
                  style={{ transform: [{ rotate: expandedSections.deals ? '90deg' : '0deg' }] }}
                />
              </View>

              {expandedSections.deals && (
                <>
                  {deals.length === 0 ? (
                    <Text style={styles.emptyText}>No deals to show right now — go close one with a brother.</Text>
                  ) : (
                    deals.map((deal) => (
                      <TouchableOpacity
                        key={deal.id}
                        style={styles.detailCard}
                        onPress={() => router.push({ pathname: '/deal-detail', params: { id: deal.id } } as any)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.itemTitle}>{deal.title}</Text>
                        <Text style={styles.itemSubText}>₹{deal.amount}</Text>
                        <Text style={styles.itemMeta}>{formatTimestamp(deal.created_at)}</Text>

                        {expandedDeals[deal.id] && (
                          <View style={styles.detailContent}>
                            <Text style={styles.detailLine}>
                              From:{' '}
                              {deal.deal_type === 'wevysya_deal'
                                ? 'WeVysya'
                                : getMemberName(deal.from_member_id || '')}
                            </Text>
                            <Text style={styles.detailLine}>
                              To: {getMemberName(deal.to_member_id || deal.creator_id)}
                            </Text>
                            <Text style={styles.detailLine}>
                              Description: {deal.description || 'No description'}
                            </Text>
                          </View>
                        )}

                        <TouchableOpacity
                          style={styles.viewMoreButton}
                          onPress={(e) => { e.stopPropagation(); toggleExpanded(deal.id, setExpandedDeals); }}>
                          <Text style={styles.viewMoreText}>
                            {expandedDeals[deal.id] ? 'View less' : 'View more'}
                          </Text>
                        </TouchableOpacity>
                      </TouchableOpacity>
                    ))
                  )}
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => toggleSection('meetings')}
              style={styles.sectionCard}
            >
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionLeft}>
                  <View style={[styles.sectionIcon, { backgroundColor: 'rgba(49,117,89,0.25)' }]}>
                    <Users size={18} color={colors.accent_green_glow} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>i2We meetings</Text>
                    <Text style={styles.sectionPreview}>
                      {meetings.length > 0
                        ? `${meetings.filter((m) => m.status === 'scheduled').length} scheduled · ${meetings.length} on record`
                        : 'No one-to-one notes yet'}
                    </Text>
                  </View>
                </View>
                <ChevronRight
                  size={18}
                  color={colors.text_muted}
                  style={{ transform: [{ rotate: expandedSections.meetings ? '90deg' : '0deg' }] }}
                />
              </View>

              {expandedSections.meetings && (
                <>
                  {meetings.length === 0 ? (
                    <Text style={styles.emptyText}>No i2We yet — one coffee this week is enough to start.</Text>
                  ) : (
                    meetings.map((meeting) => (
                      <TouchableOpacity
                        key={meeting.id}
                        style={styles.detailCard}
                        onPress={() => router.push({ pathname: '/i2we-detail', params: { id: meeting.id } } as any)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.itemTitle}>Meeting</Text>
                        <Text style={styles.itemSubText}>
                          {new Date(meeting.meeting_date).toLocaleString()}
                        </Text>
                        <Text style={styles.itemMeta}>{formatTimestamp(meeting.created_at)}</Text>

                        {expandedMeetings[meeting.id] && (
                          <View style={styles.detailContent}>
                            <Text style={styles.detailLine}>Status: {formatLabel(meeting.status)}</Text>
                            <Text style={styles.detailLine}>
                              Member 1: {getMemberName(meeting.member_1_id)}
                            </Text>
                            <Text style={styles.detailLine}>
                              Member 2: {getMemberName(meeting.member_2_id)}
                            </Text>
                            <Text style={styles.detailLine}>Notes: {meeting.notes || 'No notes'}</Text>
                          </View>
                        )}

                        <TouchableOpacity
                          style={styles.viewMoreButton}
                          onPress={(e) => { e.stopPropagation(); toggleExpanded(meeting.id, setExpandedMeetings); }}>
                          <Text style={styles.viewMoreText}>
                            {expandedMeetings[meeting.id] ? 'View less' : 'View more'}
                          </Text>
                        </TouchableOpacity>
                      </TouchableOpacity>
                    ))
                  )}
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => toggleSection('suggestions')}
              style={[styles.sectionCard, styles.saviCard]}
            >
              <View style={styles.sectionHeaderRow}>
                <View style={styles.sectionLeft}>
                  <View style={[styles.sectionIcon, { backgroundColor: 'rgba(52,211,153,0.2)' }]}>
                    <Sparkles size={18} color={colors.accent_green_bright} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionTitle}>A nudge from Savi</Text>
                    <Text style={styles.sectionPreview}>
                      {aiSuggestions.length > 0
                        ? aiSuggestions[0].summary
                        : 'Savi will drop in once there is something worth saying'}
                    </Text>
                  </View>
                </View>
                <ChevronRight
                  size={18}
                  color={colors.text_muted}
                  style={{ transform: [{ rotate: expandedSections.suggestions ? '90deg' : '0deg' }] }}
                />
              </View>

              {expandedSections.suggestions && (
                <>
                  {aiSuggestions.length === 0 ? (
                    <Text style={styles.emptyText}>All quiet from Savi's end — your house is in order.</Text>
                  ) : (
                    aiSuggestions.map((suggestion) => (
                      <View key={suggestion.id} style={styles.detailCard}>
                        <Text style={styles.itemTitle}>{suggestion.title}</Text>
                        <Text style={styles.itemSubText}>{suggestion.summary}</Text>

                        {expandedSuggestions[suggestion.id] && (
                          <View style={styles.detailContent}>
                            <Text style={styles.detailLine}>{suggestion.detail}</Text>
                          </View>
                        )}

                        <TouchableOpacity
                          style={styles.viewMoreButton}
                          onPress={() => toggleExpanded(suggestion.id, setExpandedSuggestions)}>
                          <Text style={styles.viewMoreText}>
                            {expandedSuggestions[suggestion.id] ? 'View less' : 'View more'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ))
                  )}
                </>
              )}
            </TouchableOpacity>
          </>
        )}

        {!isLoading &&
          filteredLinks.length === 0 &&
          deals.length === 0 &&
          meetings.length === 0 &&
          aiSuggestions.length === 0 && (
          <AIEmptyState message="Quiet here for now. Want Savi to point you to a few members worth meeting?" />
        )}
      <DevelopedByFooter />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg_primary,
  },
  scrollContent: {
    paddingTop: 60,
    paddingBottom: 160,
    paddingHorizontal: spacing.xl,
  },
  headerContainer: {
    marginBottom: spacing.xxl,
  },
  header: {
    textAlign: 'center',
    fontFamily: 'Poppins-Bold',
    fontSize: 42,
    color: colors.text_primary,
    letterSpacing: -1,
    marginTop: spacing.lg,
  },
  headerSubtitle: {
    textAlign: 'center',
    fontFamily: 'Poppins-Regular',
    fontSize: fontSize.sm,
    color: colors.text_muted,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  statChip: {
    flex: 1,
    backgroundColor: colors.bg_secondary,
    borderRadius: borderRadius.card,
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.18)',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
  },
  statNumber: {
    fontFamily: 'Poppins-Bold',
    fontSize: 28,
    color: colors.accent_green_bright,
    lineHeight: 32,
  },
  statLabel: {
    fontFamily: 'Poppins-Medium',
    fontSize: 11,
    color: colors.text_muted,
    letterSpacing: 1.2,
    marginTop: 2,
    textTransform: 'uppercase',
  },
  sectionCard: {
    backgroundColor: colors.bg_secondary,
    borderRadius: borderRadius.card,
    borderWidth: 1,
    borderColor: colors.border_secondary,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  saviCard: {
    borderColor: 'rgba(52,211,153,0.4)',
    backgroundColor: 'rgba(13,57,52,0.5)',
  },
  sectionTitle: {
    fontFamily: 'Poppins-SemiBold',
    fontSize: fontSize.md,
    color: colors.text_primary,
  },
  sectionPreview: {
    fontFamily: 'Poppins-Regular',
    fontSize: 12.5,
    color: colors.text_muted,
    marginTop: 2,
  },
  sectionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  sectionIcon: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionToggleButton: {
    backgroundColor: colors.bg_card,
    borderRadius: borderRadius.button,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border_secondary,
  },
  sectionToggleText: {
    fontFamily: 'Poppins-Medium',
    fontSize: fontSize.sm,
    color: colors.text_secondary,
  },
  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  filterButton: {
    flex: 1,
    borderRadius: borderRadius.button,
    backgroundColor: colors.bg_primary,
    borderWidth: 1,
    borderColor: colors.border_primary,
    paddingVertical: spacing.sm,
    alignItems: 'center',
  },
  filterButtonActive: {
    backgroundColor: colors.accent_green_bright,
    borderColor: colors.accent_green_bright,
  },
  filterText: {
    fontFamily: 'Poppins-Medium',
    fontSize: fontSize.sm,
    color: colors.text_secondary,
  },
  filterTextActive: {
    color: colors.bg_primary,
  },
  detailCard: {
    backgroundColor: colors.bg_card,
    borderRadius: borderRadius.button,
    borderWidth: 1,
    borderColor: colors.border_secondary,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  itemTitle: {
    fontFamily: 'Poppins-Medium',
    fontSize: fontSize.md,
    color: colors.text_primary,
  },
  itemSubText: {
    fontFamily: 'Poppins-Regular',
    fontSize: fontSize.sm,
    color: colors.text_secondary,
    marginTop: spacing.xs,
  },
  itemMeta: {
    fontFamily: 'Poppins-Regular',
    fontSize: fontSize.xs,
    color: colors.text_muted,
    marginTop: spacing.xs,
  },
  detailContent: {
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
    gap: spacing.xs,
  },
  detailLine: {
    fontFamily: 'Poppins-Regular',
    fontSize: fontSize.sm,
    color: colors.text_secondary,
  },
  viewMoreButton: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accent_green_bright,
    borderRadius: borderRadius.button,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
  },
  viewMoreText: {
    fontFamily: 'Poppins-Medium',
    fontSize: fontSize.sm,
    color: colors.bg_primary,
  },
  emptyText: {
    fontFamily: 'Poppins-Regular',
    fontSize: fontSize.sm,
    color: colors.text_muted,
  },
});
