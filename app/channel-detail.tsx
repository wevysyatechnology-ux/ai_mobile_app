import { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  Alert,
  Modal,
  Pressable,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import AddButton from '@/components/shared/AddButton';
import { channelsService } from '@/services/channelsService';
import { DealsService } from '@/services/dealsService';
import { I2WeService } from '@/services/i2weService';
import { LinksService } from '@/services/linksService';
import { EventsService, EventMeeting } from '@/services/eventsService';
import { Channel, ChannelPost, ChannelPostWithAuthor, CoreDeal, CoreI2We, CoreLink } from '@/types/database';
import { useAuth } from '@/contexts/AuthContext';
import { COLORS, SPACING, TYPOGRAPHY, RADIUS } from '@/constants/theme';
import DevelopedByFooter from '@/components/shared/DevelopedByFooter';
import PostCard from '@/components/channels/PostCard';
import { supabase } from '@/lib/supabase';
import { format, isToday, isTomorrow } from 'date-fns';

import { keyboardDismissProps } from '@/hooks/useFormFields';
import { formatLabel } from '@/utils/formatLabel';
export default function ChannelDetailScreen() {
  const { channelId, channelSlug } = useLocalSearchParams();
  const { user } = useAuth();
  const [channel, setChannel] = useState<Channel | null>(null);
  const [posts, setPosts] = useState<ChannelPostWithAuthor[]>([]);
  const [links, setLinks] = useState<CoreLink[]>([]);
  const [deals, setDeals] = useState<CoreDeal[]>([]);
  const [meetings, setMeetings] = useState<CoreI2We[]>([]);
  const [events, setEvents] = useState<EventMeeting[]>([]);
  const [eventsTab, setEventsTab] = useState<'upcoming' | 'completed'>('upcoming');
  const [loading, setLoading] = useState(true);
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [creating, setCreating] = useState(false);
  const [linksFilter, setLinksFilter] = useState<'all' | 'received' | 'given'>('all');
  const [selectedLink, setSelectedLink] = useState<CoreLink | null>(null);
  const [selectedDeal, setSelectedDeal] = useState<CoreDeal | null>(null);
  const [memberNames, setMemberNames] = useState<Record<string, string>>({});

  const filteredLinks = useMemo(() => {
    if (!user?.id) return links;

    if (linksFilter === 'received') {
      return links.filter((link) => link.to_user_id === user.id);
    }

    if (linksFilter === 'given') {
      return links.filter((link) => link.from_user_id === user.id);
    }

    return links;
  }, [links, linksFilter, user?.id]);

  useEffect(() => {
    loadChannelData();
  }, [channelSlug]);

  const getChannelType = (slug: string | null | undefined) => {
    const normalizedSlug = (slug || '').toLowerCase();

    if (normalizedSlug.includes('link')) return 'links';
    if (normalizedSlug.includes('deal')) return 'deals';
    if (
      normalizedSlug.includes('i2We') ||
      normalizedSlug.includes('i2we') || normalizedSlug.includes('12we') ||
      normalizedSlug.includes('meeting')
    ) {
      return 'meetings';
    }
    if (normalizedSlug.includes('event')) return 'events';

    return 'posts';
  };

  // Resolves from_user_id/to_user_id on links to display names ("From"/"To") in
  // the list and detail modal. Mirrors app/(tabs)/activity.tsx's memberNames
  // resolution: direct profiles lookup first, then a fallback through the secure
  // get_house_members RPC for ids hidden by profile RLS.
  const loadMemberNamesFor = async (rawIds: (string | null | undefined)[]) => {
    const ids = Array.from(new Set(rawIds.filter((id): id is string => !!id)));
    if (ids.length === 0) return;

    const combinedNameMap: Record<string, string> = {};

    // get_member_names returns just id + full_name for ANY member (including other houses), which
    // profile RLS would otherwise hide as "Unknown".
    const { data: nameRows, error: nameError } = await supabase.rpc('get_member_names', { p_ids: ids });
    if (!nameError && nameRows) {
      for (const row of nameRows as { id: string; full_name: string }[]) {
        if (row.id && row.full_name) combinedNameMap[row.id] = row.full_name.trim();
      }
    }

    // Fallbacks (used until the RPC exists): the profile row itself, then the members of the user's houses.
    const stillMissing = ids.filter((id) => !combinedNameMap[id]);
    if (stillMissing.length > 0) {
      const { data: profileRows, error } = await supabase
        .from('profiles')
        .select('id, full_name')
        .in('id', stillMissing);
      if (!error && profileRows) {
        for (const row of profileRows) {
          if (row.id && row.full_name) combinedNameMap[row.id] = row.full_name;
        }
      }
    }

    const unresolvedIds = ids.filter((id) => !combinedNameMap[id]);
    if (unresolvedIds.length > 0) {
      const houses = await LinksService.getUserHouses().catch(() => []);
      for (const house of houses) {
        const members = await LinksService.getHouseMembers(house.id).catch(() => []);
        for (const member of members) {
          if (member.id && member.full_name) combinedNameMap[member.id] = member.full_name;
        }
      }
    }

    setMemberNames((previous) => ({ ...previous, ...combinedNameMap }));
  };

  // Who gave the deal: the member it came from, WeVysya, or "Self" when the member sourced it.
  const dealSourceName = (deal: CoreDeal) => {
    if (deal.deal_type === 'wevysya_deal' && !deal.from_member_id) return 'WeVysya';
    if (!deal.from_member_id) return 'Not recorded';
    if (deal.from_member_id === user?.id) return 'Self';
    return memberNames[deal.from_member_id] || 'Unknown';
  };

  const loadLinkMemberNames = (linksData: CoreLink[]) =>
    loadMemberNamesFor(linksData.flatMap((link) => [link.from_user_id, link.to_user_id]));

  const loadStructuredChannelData = async (slug: string) => {
    const channelType = getChannelType(slug);

    if (channelType === 'links') {
      const linksData = await LinksService.getMyLinks().catch(() => []);
      setLinks(linksData);
      setDeals([]);
      setMeetings([]);
      setPosts([]);
      await loadLinkMemberNames(linksData);
      return;
    }

    if (channelType === 'deals') {
      const dealsData = await DealsService.getMyDeals().catch(() => []);
      setDeals(dealsData);
      setLinks([]);
      setMeetings([]);
      setPosts([]);
      await loadMemberNamesFor(dealsData.flatMap((deal) => [deal.from_member_id, deal.creator_id]));
      return;
    }

    if (channelType === 'meetings') {
      const meetingsData = await I2WeService.getMyMeetings().catch(() => []);
      setMeetings(meetingsData);
      setLinks([]);
      setDeals([]);
      setPosts([]);
      return;
    }

    if (channelType === 'events') {
      const [upcoming, completed] = await Promise.all([
        EventsService.getUpcomingEvents().catch(() => []),
        EventsService.getCompletedEvents().catch(() => []),
      ]);
      setEvents([...upcoming, ...completed]);
      setLinks([]);
      setDeals([]);
      setMeetings([]);
      setPosts([]);
      return;
    }

    const postsData = await channelsService.getChannelPostsWithAuthor(channelId as string);
    setPosts(postsData);
    setLinks([]);
    setDeals([]);
    setMeetings([]);
  };

  const getDisplayDescription = (targetChannel: Channel) => {
    const normalizedSlug = (targetChannel.slug || '').toLowerCase();
    const normalizedName = (targetChannel.name || '').toLowerCase();
    const isI2WeChannel =
      normalizedSlug.includes('i2We') ||
      normalizedSlug.includes('i2we') || normalizedSlug.includes('12we') ||
      normalizedSlug.includes('meeting') ||
      normalizedName.includes('i2We') ||
      normalizedName.includes('meeting');
    const isLinksChannel =
      normalizedSlug === 'links' || normalizedName === 'links';

    if (isI2WeChannel) return 'Track one-on-one meetings';
    if (isLinksChannel) return 'Share Links Easily';
    return targetChannel.description;
  };

  useEffect(() => {
    if (!channel?.id || getChannelType(channel.slug) !== 'posts') return;

    const subscription = supabase
      .channel(`channel-posts-${channel.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'channel_posts',
          filter: `channel_id=eq.${channel.id}`,
        },
        async () => {
          const postsData = await channelsService.getChannelPostsWithAuthor(channel.id);
          setPosts(postsData);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscription);
    };
  }, [channel?.id]);

  const loadChannelData = async () => {
    try {
      setLoading(true);
      const channelData = await channelsService.getChannelBySlug(channelSlug as string);
      if (channelData) {
        setChannel(channelData);
        await loadStructuredChannelData(channelData.slug);
      }
    } catch (error) {
      console.error('Error loading channel data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePost = async () => {
    if (!user || !channel || !newPostTitle.trim()) {
      Alert.alert('Missing title', 'Please add a short title for your post.');
      return;
    }

    try {
      setCreating(true);
      const post = await channelsService.createPost(user.id, {
        channel_id: channel.id,
        title: newPostTitle.trim(),
        content: newPostContent.trim(),
        post_type: channel.slug,
      });

      if (post) {
        const refreshed = await channelsService.getChannelPostsWithAuthor(channel.id);
        setPosts(refreshed);
        setNewPostTitle('');
        setNewPostContent('');
        setShowCreatePost(false);
        Alert.alert('Posted', 'Your post is live — members can see it now.');
      } else {
        Alert.alert('Could not post', 'Something went wrong. Please try once more.');
      }
    } catch (error) {
      console.error('Error creating post:', error);
      Alert.alert('Could not post', 'Something went wrong. Please try once more.');
    } finally {
      setCreating(false);
    }
  };

  const handleHeaderAction = () => {
    if (!channel) return;

    const channelType = getChannelType(channel.slug);

    if (channelType === 'links') {
      router.push('/links-form');
      return;
    }

    if (channelType === 'deals') {
      router.push('/deals-form');
      return;
    }

    if (channelType === 'meetings') {
      router.push('/i2we-form');
      return;
    }

    if (channelType === 'events') {
      router.push('/event-meetings');
      return;
    }

    setShowCreatePost(!showCreatePost);
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  if (!channel) {
    return (
      <View style={styles.errorContainer}>
        <Text style={styles.errorText}>We could not find this channel.</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <ChevronLeft size={24} color={COLORS.text} />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>{channel.name}</Text>
        </View>
        <AddButton onPress={handleHeaderAction} accessibilityLabel={`New ${channel.name}`} />
      </View>

      <ScrollView
        style={styles.content}
        contentContainerStyle={styles.contentContainer}
        {...keyboardDismissProps}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.descriptionCard}>
          <Text style={styles.description}>{getDisplayDescription(channel)}</Text>
        </View>

        {showCreatePost && getChannelType(channel.slug) === 'posts' && (
          <View style={styles.createPostCard}>
            <Text style={styles.createPostTitle}>Create a new post</Text>
            <TextInput
              style={styles.input}
              placeholder="Give it a short, clear title"
              placeholderTextColor={COLORS.textSecondary}
              value={newPostTitle}
              onChangeText={setNewPostTitle}
            />
            <TextInput
              style={[styles.input, styles.textArea]}
              placeholder="Add more details (optional)"
              placeholderTextColor={COLORS.textSecondary}
              value={newPostContent}
              onChangeText={setNewPostContent}
              multiline
              numberOfLines={4}
            />
            <View style={styles.createPostButtons}>
              <TouchableOpacity
                style={[styles.button, styles.buttonSecondary]}
                onPress={() => {
                  setShowCreatePost(false);
                  setNewPostTitle('');
                  setNewPostContent('');
                }}
              >
                <Text style={styles.buttonSecondaryText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.button, styles.buttonPrimary]}
                onPress={handleCreatePost}
                disabled={creating}
              >
                <Text style={styles.buttonPrimaryText}>
                  {creating ? 'Creating...' : 'Create Post'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <View style={styles.postsSection}>
          {getChannelType(channel.slug) === 'links' && (
            <>
              <Text style={styles.sectionTitle}>Links ({filteredLinks.length})</Text>

              <View style={styles.filterRow}>
                <TouchableOpacity
                  style={[styles.filterChip, linksFilter === 'all' && styles.filterChipActive]}
                  onPress={() => setLinksFilter('all')}>
                  <Text
                    style={[
                      styles.filterChipText,
                      linksFilter === 'all' && styles.filterChipTextActive,
                    ]}>
                    All
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.filterChip,
                    linksFilter === 'received' && styles.filterChipActive,
                  ]}
                  onPress={() => setLinksFilter('received')}>
                  <Text
                    style={[
                      styles.filterChipText,
                      linksFilter === 'received' && styles.filterChipTextActive,
                    ]}>
                    Received
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.filterChip, linksFilter === 'given' && styles.filterChipActive]}
                  onPress={() => setLinksFilter('given')}>
                  <Text
                    style={[
                      styles.filterChipText,
                      linksFilter === 'given' && styles.filterChipTextActive,
                    ]}>
                    Given
                  </Text>
                </TouchableOpacity>
              </View>

              {filteredLinks.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyStateText}>No links yet</Text>
                  <Text style={styles.emptyStateSubtext}>Tap + to send your first link.</Text>
                </View>
              ) : (
                filteredLinks.map((link) => (
                  <TouchableOpacity
                    key={link.id}
                    style={styles.postCard}
                    onPress={() => router.push({ pathname: '/link-detail', params: { id: link.id } } as any)}
                    activeOpacity={0.75}>
                    <View style={styles.linkHeaderRow}>
                      <Text style={styles.postTitle}>{link.title}</Text>
                      <View style={styles.linkTag}>
                        <Text style={styles.linkTagText}>
                          {link.to_user_id === user?.id ? 'Received' : 'Given'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.postContent}>Contact: {link.contact_name}</Text>
                    <Text style={styles.postContent}>
                      {link.to_user_id === user?.id
                        ? `From: ${memberNames[link.from_user_id] || 'Unknown'}`
                        : `To: ${memberNames[link.to_user_id] || 'Unknown'}`}
                    </Text>
                    <Text style={styles.postContent}>Status: {formatLabel(link.status)}</Text>
                    <Text style={styles.postDate}>
                      {new Date(link.created_at).toLocaleDateString()}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </>
          )}

          {getChannelType(channel.slug) === 'deals' && (
            <>
              <Text style={styles.sectionTitle}>Deals ({deals.length})</Text>
              {deals.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyStateText}>No deals yet</Text>
                  <Text style={styles.emptyStateSubtext}>Tap + to post your first deal.</Text>
                </View>
              ) : (
                deals.map((deal) => (
                  <TouchableOpacity
                    key={deal.id}
                    style={styles.postCard}
                    activeOpacity={0.8}
                    onPress={() => router.push({ pathname: '/deal-detail', params: { id: deal.id } } as any)}>
                    <Text style={styles.postTitle}>{deal.title}</Text>
                    <Text style={styles.postContent}>Amount: ₹{deal.amount}</Text>
                    <Text style={styles.postContent}>Received from: {dealSourceName(deal)}</Text>
                    <Text style={styles.postDate}>
                      {new Date(deal.created_at).toLocaleDateString()}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </>
          )}

          {getChannelType(channel.slug) === 'meetings' && (
            <>
              <Text style={styles.sectionTitle}>Meetings ({meetings.length})</Text>
              {meetings.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyStateText}>No meetings yet</Text>
                  <Text style={styles.emptyStateSubtext}>Tap + to log your first i2We meeting.</Text>
                </View>
              ) : (
                meetings.map((meeting) => (
                  <TouchableOpacity
                    key={meeting.id}
                    style={styles.postCard}
                    onPress={() => router.push({ pathname: '/i2we-detail', params: { id: meeting.id } } as any)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.postTitle}>i2We Meeting</Text>
                    <Text style={styles.postContent}>Status: {formatLabel(meeting.status)}</Text>
                    <Text style={styles.postContent}>
                      Date: {new Date(meeting.meeting_date).toLocaleDateString()}
                    </Text>
                    {meeting.notes && <Text style={styles.postContent}>Notes: {meeting.notes}</Text>}
                    <Text style={styles.postDate}>
                      {new Date(meeting.created_at).toLocaleDateString()}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </>
          )}

          {getChannelType(channel.slug) === 'events' && (
            <>
              <View style={styles.eventsTabRow}>
                <TouchableOpacity
                  style={[
                    styles.eventsTab,
                    eventsTab === 'upcoming' && styles.eventsTabActive,
                  ]}
                  onPress={() => setEventsTab('upcoming')}>
                  <Text
                    style={[
                      styles.eventsTabText,
                      eventsTab === 'upcoming' && styles.eventsTabTextActive,
                    ]}>
                    Upcoming ({events.filter((e) => e.event_date >= new Date().toISOString().split('T')[0]).length})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.eventsTab,
                    eventsTab === 'completed' && styles.eventsTabActive,
                  ]}
                  onPress={() => setEventsTab('completed')}>
                  <Text
                    style={[
                      styles.eventsTabText,
                      eventsTab === 'completed' && styles.eventsTabTextActive,
                    ]}>
                    Completed ({events.filter((e) => e.event_date < new Date().toISOString().split('T')[0]).length})
                  </Text>
                </TouchableOpacity>
              </View>

              {(() => {
                const today = new Date().toISOString().split('T')[0];
                const filtered = eventsTab === 'upcoming'
                  ? events.filter((e) => e.event_date >= today)
                  : events.filter((e) => e.event_date < today);

                if (filtered.length === 0) {
                  return (
                    <View style={styles.emptyState}>
                      <Text style={styles.emptyStateText}>
                        No {eventsTab} events
                      </Text>
                      <Text style={styles.emptyStateSubtext}>
                        {eventsTab === 'upcoming'
                          ? 'New events will appear here once scheduled.'
                          : 'Past events will appear here.'}
                      </Text>
                    </View>
                  );
                }

                return filtered.map((event) => {
                  const dateObj = new Date(event.event_date + 'T00:00:00');
                  const dateLabel = isToday(dateObj)
                    ? 'Today'
                    : isTomorrow(dateObj)
                    ? 'Tomorrow'
                    : format(dateObj, 'EEE, MMM d, yyyy');

                  let timeLabel = 'Time TBD';
                  if (event.event_time) {
                    const [h, m] = event.event_time.split(':').map(Number);
                    const t = new Date(); t.setHours(h, m, 0, 0);
                    timeLabel = format(t, 'h:mm a');
                  }

                  const isCompleted = eventsTab === 'completed';

                  return (
                    <View
                      key={event.id}
                      style={[
                        styles.postCard,
                        styles.eventCard,
                        isCompleted && styles.eventCardCompleted,
                      ]}>
                      <View style={styles.eventCardHeader}>
                        <View style={[
                          styles.eventLevelBadge,
                          isCompleted && styles.eventLevelBadgeDim,
                        ]}>
                          <Text style={styles.eventLevelText}>
                            {event.event_level
                              ? event.event_level.charAt(0).toUpperCase() +
                                event.event_level.slice(1)
                              : 'Event'}
                          </Text>
                        </View>
                        {isCompleted && (
                          <View style={styles.doneBadge}>
                            <Text style={styles.doneBadgeText}>✓ Done</Text>
                          </View>
                        )}
                      </View>

                      {event.title ? (
                        <Text style={styles.postTitle}>{event.title}</Text>
                      ) : null}

                      {event.description ? (
                        <Text style={styles.postContent} numberOfLines={2}>
                          {event.description}
                        </Text>
                      ) : null}

                      <Text style={styles.eventMeta}>📅 {dateLabel}</Text>
                      <Text style={styles.eventMeta}>🕐 {timeLabel}</Text>
                      <Text style={styles.eventMeta} numberOfLines={1}>
                        📍 {event.location || 'Location TBD'}
                      </Text>

                      {!isCompleted && event.meeting_link ? (
                        <TouchableOpacity
                          style={styles.joinBtn}
                          onPress={() => {
                            const link = event.meeting_link!;
                            if (link.startsWith('http://') || link.startsWith('https://')) {
                              require('react-native').Linking.openURL(link);
                            }
                          }}>
                          <Text style={styles.joinBtnText}>🎥 Join Meeting</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  );
                });
              })()}
            </>
          )}

          {getChannelType(channel.slug) === 'posts' && (
            <>
              <Text style={styles.sectionTitle}>Posts ({posts.length})</Text>
              {posts.length === 0 ? (
                <View style={styles.emptyState}>
                  <Text style={styles.emptyStateText}>Nothing posted yet</Text>
                  <Text style={styles.emptyStateSubtext}>
                    Be the first to share something in this channel.
                  </Text>
                </View>
              ) : (
                posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={{ ...post, author: (post as any).author ?? null }}
                    currentUserId={user?.id ?? null}
                  />
                ))
              )}
            </>
          )}
          <DevelopedByFooter />
        </View>
      </ScrollView>

      {/* Deal Detail Modal */}
      <Modal
        visible={!!selectedDeal}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedDeal(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedDeal(null)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            {selectedDeal && (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{selectedDeal.title}</Text>
                </View>

                <View style={styles.modalDivider} />

                <View style={styles.modalRow}>
                  <Text style={styles.modalLabel}>Amount</Text>
                  <Text style={styles.modalValue}>₹{Number(selectedDeal.amount).toLocaleString('en-IN')}</Text>
                </View>

                <View style={styles.modalRow}>
                  <Text style={styles.modalLabel}>Received from</Text>
                  <Text style={styles.modalValue}>{dealSourceName(selectedDeal)}</Text>
                </View>

                <View style={styles.modalRow}>
                  <Text style={styles.modalLabel}>Recorded by</Text>
                  <Text style={styles.modalValue}>
                    {selectedDeal.creator_id === user?.id
                      ? 'You'
                      : memberNames[selectedDeal.creator_id] || 'Unknown'}
                  </Text>
                </View>

                {selectedDeal.status ? (
                  <View style={styles.modalRow}>
                    <Text style={styles.modalLabel}>Status</Text>
                    <Text style={styles.modalValue}>{formatLabel(selectedDeal.status)}</Text>
                  </View>
                ) : null}

                {selectedDeal.description ? (
                  <View style={styles.modalRow}>
                    <Text style={styles.modalLabel}>Description</Text>
                    <Text style={styles.modalValue}>{selectedDeal.description}</Text>
                  </View>
                ) : null}

                <View style={styles.modalRow}>
                  <Text style={styles.modalLabel}>Date</Text>
                  <Text style={styles.modalValue}>
                    {new Date(selectedDeal.created_at).toLocaleDateString()}
                  </Text>
                </View>

                {selectedDeal.source_link_id ? (
                  <View style={styles.modalRow}>
                    <Text style={styles.modalLabel}>From</Text>
                    <Text style={[styles.modalValue, { color: '#6EE7B7' }]}>Converted from a Link</Text>
                  </View>
                ) : null}

                <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setSelectedDeal(null)}>
                  <Text style={styles.modalCloseBtnText}>Close</Text>
                </TouchableOpacity>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* Link Detail Modal */}
      <Modal
        visible={!!selectedLink}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedLink(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setSelectedLink(null)}>
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            {selectedLink && (
              <>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>{selectedLink.title}</Text>
                  <View style={styles.linkTag}>
                    <Text style={styles.linkTagText}>
                      {selectedLink.to_user_id === user?.id ? 'Received' : 'Given'}
                    </Text>
                  </View>
                </View>

                <View style={styles.modalDivider} />

                <View style={styles.modalRow}>
                  <Text style={styles.modalLabel}>Contact Name</Text>
                  <Text style={styles.modalValue}>{selectedLink.contact_name}</Text>
                </View>

                <View style={styles.modalRow}>
                  <Text style={styles.modalLabel}>
                    {selectedLink.to_user_id === user?.id ? 'From' : 'To'}
                  </Text>
                  <Text style={styles.modalValue}>
                    {memberNames[
                      selectedLink.to_user_id === user?.id
                        ? selectedLink.from_user_id
                        : selectedLink.to_user_id
                    ] || 'Unknown'}
                  </Text>
                </View>

                {selectedLink.contact_phone ? (
                  <View style={styles.modalRow}>
                    <Text style={styles.modalLabel}>Phone</Text>
                    <Text style={styles.modalValue}>{selectedLink.contact_phone}</Text>
                  </View>
                ) : null}

                {selectedLink.contact_email ? (
                  <View style={styles.modalRow}>
                    <Text style={styles.modalLabel}>Email</Text>
                    <Text style={styles.modalValue}>{selectedLink.contact_email}</Text>
                  </View>
                ) : null}

                <View style={styles.modalRow}>
                  <Text style={styles.modalLabel}>Status</Text>
                  <Text style={[
                    styles.modalValue,
                    selectedLink.status === 'converted' && { color: '#6EE7B7', fontWeight: '700' },
                  ]}>
                    {selectedLink.status === 'converted' ? 'Converted to a Deal' : formatLabel(selectedLink.status)}
                  </Text>
                </View>

                <View style={styles.modalRow}>
                  <Text style={styles.modalLabel}>Urgency</Text>
                  <Text style={styles.modalValue}>{selectedLink.urgency}</Text>
                </View>

                {selectedLink.description ? (
                  <View style={styles.modalRow}>
                    <Text style={styles.modalLabel}>Description</Text>
                    <Text style={styles.modalValue}>{selectedLink.description}</Text>
                  </View>
                ) : null}

                <View style={styles.modalRow}>
                  <Text style={styles.modalLabel}>Date</Text>
                  <Text style={styles.modalValue}>
                    {new Date(selectedLink.created_at).toLocaleDateString()}
                  </Text>
                </View>

                {/* Convert-to-Deal actions — only for the receiver, only if not already converted */}
                {selectedLink.to_user_id === user?.id && selectedLink.status !== 'converted' && selectedLink.status !== 'closed' && (
                  <View style={styles.linkActionsRow}>
                    <TouchableOpacity
                      style={styles.linkActionPrimary}
                      onPress={async () => {
                        const link = selectedLink;
                        setSelectedLink(null);
                        router.push({
                          pathname: '/deals-form',
                          params: {
                            source_link_id: link.id,
                            title: link.title,
                            description: link.description || '',
                            from_member_id: link.from_user_id,
                          },
                        } as any);
                      }}>
                      <Text style={styles.linkActionPrimaryText}>Apply as Deal</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.linkActionGhost}
                      onPress={async () => {
                        try {
                          await LinksService.convertLinkToDeal(selectedLink);
                          setSelectedLink(null);
                          // Optimistic refresh — pull updated links list
                          loadChannelData();
                        } catch (err: any) {
                          console.error('[convertLinkToDeal]', err);
                        }
                      }}>
                      <Text style={styles.linkActionGhostText}>Mark as Converted</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {selectedLink.status === 'converted' && selectedLink.closed_as_deal_id && (
                  <TouchableOpacity
                    style={styles.linkActionPrimary}
                    onPress={() => {
                      setSelectedLink(null);
                      // Jump to the deal (deals live in channel-detail too, so route there)
                      router.push('/(tabs)/activity');
                    }}>
                    <Text style={styles.linkActionPrimaryText}>View Deal</Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setSelectedLink(null)}>
                  <Text style={styles.modalCloseBtnText}>Close</Text>
                </TouchableOpacity>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  errorText: {
    fontSize: TYPOGRAPHY.sizes.lg,
    color: COLORS.textSecondary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.xl + 20,
    paddingBottom: SPACING.lg,
    backgroundColor: COLORS.background,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  headerContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  headerIcon: {
    fontSize: 24,
  },
  headerTitle: {
    fontSize: TYPOGRAPHY.sizes.lg,
    fontWeight: '600',
    color: COLORS.text,
  },
  iconButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
  contentContainer: {
    padding: SPACING.lg,
  },
  descriptionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  description: {
    fontSize: TYPOGRAPHY.sizes.md,
    color: COLORS.textSecondary,
    lineHeight: 22,
  },
  createPostCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.lg,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  createPostTitle: {
    fontSize: TYPOGRAPHY.sizes.lg,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: SPACING.md,
  },
  input: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    fontSize: TYPOGRAPHY.sizes.md,
    color: COLORS.text,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  textArea: {
    height: 100,
    textAlignVertical: 'top',
  },
  createPostButtons: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  button: {
    flex: 1,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  buttonPrimary: {
    backgroundColor: COLORS.primary,
  },
  buttonSecondary: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  buttonPrimaryText: {
    fontSize: TYPOGRAPHY.sizes.md,
    fontWeight: '600',
    color: COLORS.onPrimary,
  },
  buttonSecondaryText: {
    fontSize: TYPOGRAPHY.sizes.md,
    fontWeight: '600',
    color: COLORS.text,
  },
  postsSection: {
    marginTop: SPACING.lg,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.sizes.lg,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: SPACING.md,
  },
  filterRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginBottom: SPACING.md,
  },
  filterChip: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  filterChipText: {
    fontSize: TYPOGRAPHY.sizes.sm,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  filterChipTextActive: {
    color: COLORS.onPrimary,
  },
  emptyState: {
    padding: SPACING.xl * 2,
    alignItems: 'center',
  },
  emptyStateText: {
    fontSize: TYPOGRAPHY.sizes.lg,
    fontWeight: '600',
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
  },
  emptyStateSubtext: {
    fontSize: TYPOGRAPHY.sizes.sm,
    color: COLORS.textTertiary,
    textAlign: 'center',
  },
  postCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  postTitle: {
    fontSize: TYPOGRAPHY.sizes.md,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: SPACING.xs,
  },
  linkHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  linkTag: {
    backgroundColor: 'rgba(52, 211, 153, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.35)',
    borderRadius: RADIUS.md,
    paddingVertical: 2,
    paddingHorizontal: SPACING.sm,
  },
  linkTagText: {
    fontSize: TYPOGRAPHY.sizes.xs,
    color: COLORS.text,
    fontWeight: '600',
  },
  postContent: {
    fontSize: TYPOGRAPHY.sizes.sm,
    color: COLORS.textSecondary,
    lineHeight: 20,
    marginBottom: SPACING.sm,
  },
  postDate: {
    fontSize: TYPOGRAPHY.sizes.xs,
    color: COLORS.textTertiary,
  },
  // Events
  eventsTabRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 4,
    marginBottom: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  eventsTab: {
    flex: 1,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    borderRadius: RADIUS.md,
  },
  eventsTabActive: {
    backgroundColor: 'rgba(52, 211, 153, 0.15)',
  },
  eventsTabText: {
    fontSize: TYPOGRAPHY.sizes.sm,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  eventsTabTextActive: {
    color: COLORS.primary,
  },
  eventCard: {
    borderLeftWidth: 3,
    borderLeftColor: COLORS.primary,
  },
  eventCardCompleted: {
    borderLeftColor: COLORS.textSecondary,
    opacity: 0.85,
  },
  eventCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  eventLevelBadge: {
    backgroundColor: 'rgba(52, 211, 153, 0.15)',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  eventLevelBadgeDim: {
    backgroundColor: 'rgba(156,163,175,0.15)',
  },
  eventLevelText: {
    fontSize: TYPOGRAPHY.sizes.xs,
    fontWeight: '600',
    color: COLORS.primary,
    textTransform: 'capitalize',
  },
  doneBadge: {
    backgroundColor: 'rgba(52, 211, 153, 0.1)',
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 2,
  },
  doneBadgeText: {
    fontSize: TYPOGRAPHY.sizes.xs,
    fontWeight: '600',
    color: COLORS.primary,
  },
  eventMeta: {
    fontSize: TYPOGRAPHY.sizes.sm,
    color: COLORS.textSecondary,
    marginTop: 3,
  },
  joinBtn: {
    marginTop: SPACING.md,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
  },
  joinBtnText: {
    fontSize: TYPOGRAPHY.sizes.sm,
    fontWeight: '700',
    color: COLORS.onPrimary || '#000',
  },
  // Link detail modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.xl,
    paddingBottom: SPACING.xl + 16,
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  modalTitle: {
    fontSize: TYPOGRAPHY.sizes.lg,
    fontWeight: '700',
    color: COLORS.text,
    flex: 1,
    marginRight: SPACING.md,
  },
  modalDivider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginBottom: SPACING.md,
  },
  modalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
  },
  modalLabel: {
    fontSize: TYPOGRAPHY.sizes.sm,
    color: COLORS.textSecondary,
    fontWeight: '600',
    flex: 1,
  },
  modalValue: {
    fontSize: TYPOGRAPHY.sizes.sm,
    color: COLORS.text,
    flex: 2,
    textAlign: 'right',
  },
  modalCloseBtn: {
    marginTop: SPACING.md,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  modalCloseBtnText: {
    fontSize: TYPOGRAPHY.sizes.md,
    fontWeight: '700',
    color: COLORS.onPrimary || '#000',
  },
  linkActionsRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
  },
  linkActionPrimary: {
    flex: 1,
    backgroundColor: '#34D399',
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
  },
  linkActionPrimaryText: {
    fontSize: TYPOGRAPHY.sizes.md,
    fontWeight: '700',
    color: '#14231F',
  },
  linkActionGhost: {
    flex: 1,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(52,211,153,0.5)',
    backgroundColor: 'rgba(13,57,52,0.4)',
  },
  linkActionGhostText: {
    fontSize: TYPOGRAPHY.sizes.sm,
    fontWeight: '600',
    color: '#6EE7B7',
  },
});
