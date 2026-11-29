import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Image, Dimensions, Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import OptimizedImage from '../../components/ui/OptimizedImage';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { FONTS } from '../../constants/theme';
import { useTheme } from '../../contexts/ThemeContext';
import { useUnits } from '../../contexts/UnitContext';
import { displayStoredWeight, displayStoredHeight, formatWeightValue, weightUnit } from '../../utils/units';
import { P } from '../../constants/homeTheme';
import { UserProfileSkeleton } from '../../components/ui/Skeleton';
import { API_URL } from '../../utils/api';
import { getToken } from '../../utils/tokenStorage';
import { formatDuration, formatDateShort, formatDateTime } from '../../utils/datetime';
import StreakIcon from '../../components/ui/StreakIcon';

const { width: SW } = Dimensions.get('window');


const TIERS = [
  { name: 'Bronze',      color: '#CD7F32', gradient: ['#CD7F32','#8B4513'] as [string,string], mcIcon: 'shield' },
  { name: 'Silver',      color: '#B0B8C1', gradient: ['#C0C0C0','#808080'] as [string,string], mcIcon: 'shield-half-full' },
  { name: 'Gold',        color: '#F7CB16', gradient: ['#FFD700','#B8860B'] as [string,string], mcIcon: 'trophy' },
  { name: 'Platinum',    color: '#00C9C8', gradient: ['#00C9C8','#007BFF'] as [string,string], mcIcon: 'diamond-stone' },
  { name: 'Diamond',     color: '#7DD4F8', gradient: ['#B9F2FF','#00BFFF'] as [string,string], mcIcon: 'diamond' },
  { name: 'Master',      color: '#9B59B6', gradient: ['#9B59B6','#6C3483'] as [string,string], mcIcon: 'crown' },
  { name: 'Grandmaster', color: '#E91E63', gradient: ['#E91E63','#880E4F'] as [string,string], mcIcon: 'crown-outline' },
  { name: 'Elite',       color: '#FF5722', gradient: ['#FF5722','#BF360C'] as [string,string], mcIcon: 'sword-cross' },
  { name: 'Champion',    color: '#E00000', gradient: ['#E00000','#7F0000'] as [string,string], mcIcon: 'fire' },
  { name: 'Legend',      color: '#FF9900', gradient: ['#FF9900','#E00000'] as [string,string], mcIcon: 'star-four-points' },
];
function getTier(name: string) { return TIERS.find(t => t.name === name) ?? TIERS[0]; }

const REST_TYPE_CONFIG: Record<string, { letter: string; color: string }> = {
  fatigue:       { letter: 'F', color: '#3B82F6' },
  sick:          { letter: 'S', color: '#F59E0B' },
  injury:        { letter: 'I', color: '#EF4444' },
  after_workout: { letter: 'A', color: '#14B8A6' },
  late:          { letter: 'L', color: '#8B5CF6' },
  other:         { letter: 'O', color: '#6B7280' },
};

function getRestCfg(type?: string) {
  return REST_TYPE_CONFIG[type ?? 'fatigue'] ?? REST_TYPE_CONFIG.fatigue;
}


export default function PublicProfileScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { unitSystem } = useUnits();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  const [workouts, setWorkouts] = useState<any[]>([]);
  const [splits, setSplits] = useState<any[]>([]);
  const [restDays, setRestDays] = useState<Record<string, string>>({});
  const [canViewFull, setCanViewFull] = useState(true);
  const [followStatus, setFollowStatus] = useState<string | null>(null);
  const [hasPendingFromTarget, setHasPendingFromTarget] = useState(false);
  const [isFollowingBack, setIsFollowingBack] = useState(false);
  const [showUnfollowModal, setShowUnfollowModal] = useState(false);
  const [myId, setMyId] = useState<number | null>(null);

  useEffect(() => { fetchData(); }, [id]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const token = await getToken();
      const userData = await AsyncStorage.getItem('userData');
      if (userData) setMyId(JSON.parse(userData).id);

      const res = await axios.get(`${API_URL}/profile/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setUser(res.data.user);
      setWorkouts(res.data.workouts || []);
      setRestDays(res.data.rest_days || {});
      setCanViewFull(res.data.can_view_full !== false);
      setFollowStatus(res.data.follow_status);
      setHasPendingFromTarget(res.data.has_pending_from_target || false);
      setIsFollowingBack(res.data.is_following_back || false);

      // Fetch user's shared splits
      try {
        const splitsRes = await axios.get(`${API_URL}/workouts/shared-splits`, {
          params: { creator_id: id, limit: 10 },
          headers: { Authorization: `Bearer ${token}` }
        });
        setSplits(splitsRes.data.data || []);
      } catch (e) {
        console.error('Failed to fetch splits:', e);
      }
    } catch (err: any) {
      console.error('Profile fetch error:', err?.response?.status, err?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleFollow = async () => {
    if (followStatus === 'accepted') {
      setShowUnfollowModal(true);
      return;
    }
    if (followStatus === 'pending') {
      setShowUnfollowModal(true);
      return;
    }
    const prevStatus = followStatus;
    setFollowStatus(user?.is_private ? 'pending' : 'accepted');
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/profile/${id}/follow`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      setFollowStatus(prevStatus);
    }
  };

  const handleUnfollowOnly = async () => {
    setShowUnfollowModal(false);
    const prevStatus = followStatus;
    setFollowStatus(null);
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/profile/${id}/unfollow`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      setFollowStatus(prevStatus);
    }
  };

  const handleCancelRequest = async () => {
    setShowUnfollowModal(false);
    const prevStatus = followStatus;
    setFollowStatus(null);
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/profile/${id}/unfollow`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      setFollowStatus(prevStatus);
    }
  };

  const handleUnfollowAndRemove = async () => {
    setShowUnfollowModal(false);
    const prevStatus = followStatus;
    setFollowStatus(null);
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/profile/${id}/unfollow`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      await axios.post(`${API_URL}/profile/${id}/remove-follower`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      setFollowStatus(prevStatus);
    }
  };

  const handleAccept = async () => {
    const prevPending = hasPendingFromTarget;
    setHasPendingFromTarget(false);
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/profile/${id}/accept-follow`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      setHasPendingFromTarget(prevPending);
    }
  };

  const handleDeny = async () => {
    const prevPending = hasPendingFromTarget;
    setHasPendingFromTarget(false);
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/profile/${id}/deny-follow`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      setHasPendingFromTarget(prevPending);
    }
  };

  if (loading) {
    return <UserProfileSkeleton />;
  }

  if (!user) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg }]}>
        <MaterialCommunityIcons name="account-off-outline" size={72} color={P.border} />
        <Text style={[styles.emptyTitle, { color: colors.text }]}>Athlete not found</Text>
        <TouchableOpacity onPress={() => router.back()} style={[styles.backPill, isDark && { backgroundColor: colors.primary }]}>
          <Ionicons name="chevron-back" size={16} color="#FFF" />
          <Text style={styles.backPillText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const tier = getTier(user.league_tier ?? 'Bronze');
  const isDarkText = ['Silver','Gold','Diamond','Legend'].includes(user.league_tier ?? '');
  const isOwnProfile = myId === Number(id);

  const getFollowButton = () => {
    if (isOwnProfile) return null;

    if (hasPendingFromTarget) {
      return (
        <View style={styles.followActions}>
          <TouchableOpacity style={styles.acceptBtn} onPress={handleAccept} activeOpacity={0.8}>
            <Ionicons name="checkmark" size={16} color="#FFF" />
            <Text style={styles.followBtnText}>Confirm</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.rejectBtn} onPress={handleDeny} activeOpacity={0.8}>
            <Text style={[styles.followBtnText, { color: '#FFF' }]}>Delete</Text>
          </TouchableOpacity>
        </View>
      );
    }

    if (followStatus === 'accepted') {
      return (
        <TouchableOpacity style={styles.followingBtn} onPress={handleFollow} activeOpacity={0.8}>
          <Ionicons name="checkmark" size={16} color={colors.text} />
          <Text style={[styles.followBtnText, { color: colors.text }]}>Following</Text>
        </TouchableOpacity>
      );
    }

    if (followStatus === 'pending') {
      return (
        <TouchableOpacity style={styles.requestedBtn} onPress={handleFollow} activeOpacity={0.8}>
          <Ionicons name="time-outline" size={16} color={colors.text} />
          <Text style={[styles.followBtnText, { color: colors.text }]}>Requested</Text>
        </TouchableOpacity>
      );
    }

    // Not following but they follow you → "Follow Back"
    if (isFollowingBack) {
      return (
        <TouchableOpacity style={[styles.followBtn, { backgroundColor: colors.primary }]} onPress={handleFollow} activeOpacity={0.8}>
          <Text style={styles.followBtnText}>Follow Back</Text>
        </TouchableOpacity>
      );
    }

    return (
      <TouchableOpacity style={[styles.followBtn, { backgroundColor: colors.primary }]} onPress={handleFollow} activeOpacity={0.8}>
        <Text style={styles.followBtnText}>Follow</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <Stack.Screen options={{ headerShown: false }} />

      <View style={[
        styles.header, 
        { 
          backgroundColor: isDark ? colors.bg : colors.primary,
          paddingTop: insets.top,
          paddingBottom: 8,
        }
      ]}>
        <TouchableOpacity onPress={() => router.back()} style={[styles.headerBack, { backgroundColor: isDark ? colors.inputBg : 'rgba(255,255,255,0.15)' }]}>
          <Ionicons name="chevron-back" size={22} color={isDark ? colors.primary : '#FFF'} />
        </TouchableOpacity>
        <View style={{ flex: 1 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* ── HERO CARD (always shown) ── */}
        <TouchableOpacity activeOpacity={1} style={[styles.heroCardWrap, { borderColor: isDark ? colors.border : 'rgba(37,150,190,0.2)' }]}>
          <View style={styles.heroCardOuter}>
          <LinearGradient
            colors={isDark ? ['#0D0D0D', '#050505'] : ['#2596BE', '#0d4d65']}
            start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            {/* Level badge — top right of header card */}
            <View style={styles.levelBadgeWrap}>
              <LinearGradient
                colors={tier.gradient}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={styles.levelBadgeCircle}
              >
                <Text style={styles.levelBadgeNumber}>Lvl {user.level || 1}</Text>
              </LinearGradient>
            </View>

            {/* Centered avatar */}
            <View style={styles.heroAvatarSection}>
              <View style={styles.heroAvatarWrap}>
                <View style={[styles.avatarRing, { borderColor: tier.color }]}>
                  {user.profile_pic_url ? (
                    <OptimizedImage uri={user.profile_pic_url} style={styles.avatarImg} />
                  ) : (
                    <View style={[styles.avatarPlaceholder, { backgroundColor: 'rgba(255, 255, 255, 0.2)' }]}>
                      <Ionicons name="person" size={40} color="#FFF" />
                    </View>
                  )}
                </View>
                {/* Tier badge — bottom right */}
                <View style={styles.tierBadgeWrap}>
                  <LinearGradient colors={tier.gradient} style={styles.tierBadge}>
                    <MaterialCommunityIcons
                      name={tier.mcIcon as any}
                      size={12}
                      color={isDarkText ? '#021518' : '#FFF'}
                    />
                  </LinearGradient>
                </View>
              </View>
            </View>

            {/* Name + tier badge below avatar */}
            <View style={styles.heroInfoSection}>
              <Text style={[styles.heroName, { color: isDark ? colors.text : '#FFF' }]} numberOfLines={1}>{user.full_name ?? 'Athlete'}</Text>
              <View style={[styles.leagueBadge, { backgroundColor: tier.color + '25', borderColor: tier.color }]}>
                <MaterialCommunityIcons name={tier.mcIcon as any} size={12} color={tier.color} />
                <Text style={[styles.leagueBadgeText, { color: tier.color }]}>{user.league_tier ?? 'Bronze'}</Text>
              </View>
            </View>

            {/* Followers / Following */}
            <View style={styles.followerRow}>
              <TouchableOpacity style={styles.followerItem} disabled={!canViewFull && !isOwnProfile} onPress={() => router.push({ pathname: `/profile/follow/${user.id}`, params: { type: 'followers' } })}>
                <Text style={[styles.followerCount, { color: isDark ? colors.text : '#FFF' }]}>
                  {Number(user.follower_count || 0).toLocaleString()}
                </Text>
                <Text style={[styles.followerLabel, { color: isDark ? colors.textMuted : 'rgba(255,255,255,0.6)' }]}>followers</Text>
              </TouchableOpacity>
              <View style={[styles.followerDot, { backgroundColor: isDark ? colors.textDim : 'rgba(255,255,255,0.3)' }]} />
              <TouchableOpacity style={styles.followerItem} disabled={!canViewFull && !isOwnProfile} onPress={() => router.push({ pathname: `/profile/follow/${user.id}`, params: { type: 'following' } })}>
                <Text style={[styles.followerCount, { color: isDark ? colors.text : '#FFF' }]}>
                  {Number(user.following_count || 0).toLocaleString()}
                </Text>
                <Text style={[styles.followerLabel, { color: isDark ? colors.textMuted : 'rgba(255,255,255,0.6)' }]}>following</Text>
              </TouchableOpacity>
            </View>

            {/* Follow button in hero card */}
            {!isOwnProfile && (
              <View style={styles.heroFollowRow}>
                {getFollowButton()}
              </View>
            )}
          </LinearGradient>
        </View>
        </TouchableOpacity>

        {/* ── PRIVATE PROFILE LOCK MESSAGE ── */}
        {!canViewFull && !isOwnProfile && (
          <View style={[styles.lockedCard, { backgroundColor: colors.card, borderColor: isDark ? colors.border : tier.color + '30' }]}>
            <Ionicons name="lock-closed" size={40} color={colors.textMuted} />
            <Text style={[styles.lockedTitle, { color: colors.text }]}>Private Profile</Text>
            <Text style={[styles.lockedSub, { color: colors.textMuted }]}>
              {followStatus === 'pending'
                ? 'Follow request sent. Wait for approval to see full details.'
                : 'Follow this athlete to see their full profile details.'}
            </Text>
          </View>
        )}

        {/* ── FULL PROFILE CONTENT (only when canViewFull) ── */}
        {canViewFull && (
          <>
            {/* Streak section — day cards */}
            {user.current_streak > 0 && (
              <View style={styles.streakSection}>
                <View style={styles.streakHeader}>
                  <StreakIcon streak={user.current_streak} size={28} />
                  <Text style={[styles.streakCount, { color: colors.text }]}>
                    <Text style={{ color: '#F59E0B', fontSize: 22, fontFamily: FONTS.heading }}>{user.current_streak}</Text>
                    {'  '}day streak
                  </Text>
                </View>
                {(() => {
                  const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
                  const today = new Date();
                  today.setHours(0,0,0,0);
                  const last = user.last_workout_date ? (() => {
                    const d = new Date(user.last_workout_date.replace(' ', 'T'));
                    return isNaN(d.getTime()) ? null : d;
                  })() : null;
                  const streakStart = last ? new Date(last.getTime() - (user.current_streak - 1) * 86400000) : null;
                  const toStr = (d: Date) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
                  const sStr = streakStart ? toStr(streakStart) : '';
                  const lStr = last ? toStr(last) : '';

                  const dayCount = Math.min(Math.max(user.current_streak + 2, 7), 60);
                  const days: { date: Date; ds: string; active: boolean; missed: boolean; isT: boolean; dow: number; isRest: boolean; restType: any }[] = [];
                  for (let i = dayCount - 1; i >= 0; i--) {
                    const d = new Date(today);
                    d.setDate(d.getDate() - i);
                    const ds = toStr(d);
                    const restType = restDays[ds];
                    const isRest = !!restType;
                    const active = (ds >= sStr && ds <= lStr && sStr !== '') || isRest;
                    const missed = d < today && !active && !isRest;
                    const isT = d.getTime() === today.getTime();
                    days.push({ date: d, ds, active, missed, isT, dow: d.getDay(), isRest, restType });
                  }

                  const card = (d: typeof days[0], i: number) => {
                    if (d.isRest) {
                      const cfg = getRestCfg(d.restType);
                      return (
                        <View key={i} style={[styles.dayCard, { borderColor: cfg.color, borderWidth: 1.5, backgroundColor: cfg.color + '18' }]}>
                          <View style={[styles.restDot, { backgroundColor: cfg.color }]}>
                            <Text style={styles.restLetter}>{cfg.letter}</Text>
                          </View>
                          <Text style={[styles.dayNum, { color: colors.textMuted }]}>
                            {d.date.getDate()}
                          </Text>
                        </View>
                      );
                    }
                    return (
                      <View key={i} style={[
                        styles.dayCard,
                        d.active && { backgroundColor: '#F59E0B' },
                        d.missed && { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)' },
                        (d.isT && !d.active && !d.missed) && { borderColor: '#F59E0B', borderWidth: 1.5 },
                      ]}>
                        {d.missed && <Ionicons name="close" size={10} color="#EF4444" style={styles.dayCross} />}
                        {d.active && <Ionicons name="checkmark" size={10} color="#FFF" style={styles.dayCheck} />}
                        <Text style={[
                          styles.dayNum,
                          { color: d.active ? '#FFF' : colors.textMuted },
                          d.isT && !d.active && !d.missed && { color: '#F59E0B', fontFamily: FONTS.bodyBold },
                        ]}>
                          {d.date.getDate()}
                        </Text>
                      </View>
                    );
                  };

                  const content = (
                    <View style={styles.streakCol}>
                      <View style={styles.dowRow}>
                        {days.map((d,i) => (
                          <Text key={i} style={[styles.dowLabel, { color: colors.textMuted }]}>{DAYS[d.dow]}</Text>
                        ))}
                      </View>
                      <View style={styles.dayCardRow}>
                        {days.map((d,i) => card(d, i))}
                      </View>
                    </View>
                  );

                  if (dayCount > 7) {
                    return (
                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        {content}
                      </ScrollView>
                    );
                  }
                  return content;
                })()}
              </View>
            )}

            {/* Physical Metrics — inline row */}
            <View style={[styles.metricsRow, { borderColor: colors.border }]}>
              {[
                { label: 'Height', value: displayStoredHeight(user.height, unitSystem) || '—' },
                { label: 'Weight', value: displayStoredWeight(user.weight, unitSystem) || '—' },
                { label: 'Age',    value: user.age ? `${user.age}` : '—' },
                { label: 'Gender', value: user.gender || '—' },
              ].map((m) => (
                <View key={m.label} style={styles.metricItem}>
                  <Text style={[styles.metricVal, { color: colors.text }]}>{m.value}</Text>
                  <Text style={[styles.metricLbl, { color: colors.textMuted }]}>{m.label}</Text>
                </View>
              ))}
            </View>

            {/* Splits Carousel */}
            <>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Training Splits</Text>
                <View style={[styles.sectionLine, { backgroundColor: colors.border }]} />
                {splits.length > 0 && (
                  <TouchableOpacity onPress={() => router.push({
                    pathname: `/splits/user/${user.id}`,
                    params: { name: user.full_name || 'Athlete', pic: user.profile_pic_url || '', count: splits.length }
                  })}>
                    <Text style={[styles.seeAllText, { color: tier.color }]}>See all</Text>
                  </TouchableOpacity>
                )}
              </View>
              {splits.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.splitsScroll}>
                  {splits.map((s) => {
                    const images = s.exercise_images || [];
                    return (
                      <TouchableOpacity
                        key={s.id}
                        activeOpacity={0.7}
                        onPress={() => router.push({
                          pathname: `/splits/user/${user.id}`,
                          params: { name: user.full_name || 'Athlete', pic: user.profile_pic_url || '', count: splits.length }
                        })}
                        style={[styles.splitCard, { backgroundColor: colors.card, borderColor: isDark ? colors.border : tier.color + '30' }]}
                      >
                        <View style={styles.splitImages}>
                          {images.length > 0 ? (
                            images.slice(0, 3).map((img: string, i: number) => (
                              <OptimizedImage key={i} uri={img} style={[styles.splitImg, { borderColor: colors.border }]} />
                            ))
                          ) : (
                            <View style={[styles.splitImgPlaceholder, { backgroundColor: colors.inputBg }]}>
                              <MaterialCommunityIcons name="dumbbell" size={22} color={colors.textMuted} />
                            </View>
                          )}
                        </View>
                        <Text style={[styles.splitName, { color: colors.text }]} numberOfLines={1}>{s.name}</Text>
                        <View style={styles.splitMeta}>
                          <Ionicons name="layers-outline" size={12} color={colors.textMuted} />
                          <Text style={[styles.splitMetaText, { color: colors.textMuted }]}>{s.session_count || 0} sessions</Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              ) : (
                <View style={[styles.emptySplits, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <MaterialCommunityIcons name="dumbbell" size={24} color={colors.textDim} />
                  <Text style={[styles.emptySplitsText, { color: colors.textMuted }]}>No training splits shared yet</Text>
                </View>
              )}
            </>

            {/* Recent Workouts */}
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Workouts</Text>
              <View style={[styles.sectionLine, { backgroundColor: colors.border }]} />
              <TouchableOpacity onPress={() => router.push(`/profile/workouts/${user.id}`)}>
                <Text style={[styles.seeAllText, { color: tier.color }]}>See all</Text>
              </TouchableOpacity>
            </View>

            {workouts.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: isDark ? colors.border : 'rgba(37,150,190,0.18)' }]}>
                <MaterialCommunityIcons name="calendar-plus" size={52} color={colors.primary} />
                <Text style={[styles.emptyCardTitle, { color: colors.text }]}>No Workouts Yet</Text>
                <Text style={[styles.emptyCardSub, { color: colors.textMuted }]}>This athlete hasn't logged any workouts.</Text>
              </View>
            ) : (
              workouts.map((w) => {
                const totalExs  = parseInt(w.exercise_count   || 0);
                const totalSets = parseInt(w.total_sets       || 0);
                const vol       = Number(w.total_volume) || 0;
                const dur       = formatDuration(w.total_duration_seconds);
                const hasPhoto  = !!(w.cover_photo_url || w.completion_photo_url);
                const title     = w.session_name || w.title || 'Workout Session';
                const split     = w.split_name && w.split_name !== title ? w.split_name : '';

                return (
                  <View key={w.id} style={[styles.wCard, { borderColor: isDark ? colors.border : tier.color + '30', backgroundColor: colors.card, shadowColor: isDark ? '#000000' : tier.color + '20' }]}>
                    <TouchableOpacity onPress={() => router.push(`/daily/view/${w.id}?shared=1`)} activeOpacity={0.7}>
                      <View style={styles.wCardGradient}>
                        <View style={styles.wCardRow}>
                          <View style={[styles.wImgWrap, { borderColor: colors.border }]}>
                            {hasPhoto ? (
                              <OptimizedImage uri={w.cover_photo_url || w.completion_photo_url} style={styles.wImg} />
                            ) : (
                              <View style={[styles.wImgPlaceholder, { backgroundColor: colors.inputBg }]}>
                                <MaterialCommunityIcons name="arm-flex" size={28} color={tier.color} />
                              </View>
                            )}
                            <View style={styles.doneBadge}>
                              <Text style={styles.doneBadgeText}>DONE</Text>
                            </View>
                          </View>

                          <View style={styles.wInfo}>
                            <Text style={[styles.wDate, { color: colors.textMuted }]}>{formatDateTime(w.completed_at || w.started_at)}</Text>
                            <Text style={[styles.wTitle, { color: colors.text }]} numberOfLines={1}>{title}</Text>
                            {!!split && <Text style={[styles.wSplit, { color: tier.color }]}>{split}</Text>}

                            <View style={styles.wStatsRow}>
                              <View style={styles.wStatItem}>
                                <Text style={[styles.wStatVal, { color: colors.text }]}>{totalExs}</Text>
                                <Text style={[styles.wStatLbl, { color: colors.textMuted }]}>Exs</Text>
                              </View>
                              <View style={[styles.wStatLine, { backgroundColor: tier.color + '30' }]} />
                              <View style={styles.wStatItem}>
                                <Text style={[styles.wStatVal, { color: colors.text }]}>{totalSets}</Text>
                                <Text style={[styles.wStatLbl, { color: colors.textMuted }]}>Sets</Text>
                              </View>
                              <View style={[styles.wStatLine, { backgroundColor: tier.color + '30' }]} />
                              <View style={styles.wStatItem}>
                                <Text style={[styles.wStatVal, { color: colors.text }]}>{formatWeightValue(vol, unitSystem)}</Text>
                                <Text style={[styles.wStatLbl, { color: colors.textMuted }]}>{weightUnit(unitSystem)}</Text>
                              </View>
                              <View style={[styles.wStatLine, { backgroundColor: tier.color + '30' }]} />
                              <View style={styles.wStatItem}>
                                <Text style={[styles.wStatVal, { color: colors.text }]}>{dur}</Text>
                                <Text style={[styles.wStatLbl, { color: colors.textMuted }]}>Time</Text>
                              </View>
                            </View>
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                  </View>
                );
              })
            )}
          </>
        )}
      </ScrollView>

      {/* ── Unfollow/Cancel confirmation modal ── */}
      <Modal visible={showUnfollowModal} transparent animationType="fade" onRequestClose={() => setShowUnfollowModal(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowUnfollowModal(false)}>
          <View style={[styles.unfollowSheet, { backgroundColor: colors.card }]}>
            {followStatus === 'pending' ? (
              <>
                <View style={styles.modalUserRowCentered}>
                  <View style={[styles.avatarRingSmall, { borderColor: tier.color }]}>
                    {user.profile_pic_url ? (
                      <OptimizedImage uri={user.profile_pic_url} style={styles.avatarImgSmall} />
                    ) : (
                      <View style={[styles.avatarPlaceholderSmall, { backgroundColor: colors.inputBg }]}>
                        <Ionicons name="person" size={18} color={colors.textMuted} />
                      </View>
                    )}
                  </View>
                  <Text style={[styles.modalUserName, { color: colors.text }]} numberOfLines={1}>
                    {user?.full_name ?? 'Athlete'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.modalDangerOption} onPress={handleCancelRequest} activeOpacity={0.7}>
                  <Text style={styles.modalDangerText}>Cancel Request</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalCancelOption} onPress={() => setShowUnfollowModal(false)} activeOpacity={0.7}>
                  <Text style={[styles.modalCancelText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.modalUserRowCentered}>
                  <View style={[styles.avatarRingSmall, { borderColor: tier.color }]}>
                    {user.profile_pic_url ? (
                      <OptimizedImage uri={user.profile_pic_url} style={styles.avatarImgSmall} />
                    ) : (
                      <View style={[styles.avatarPlaceholderSmall, { backgroundColor: colors.inputBg }]}>
                        <Ionicons name="person" size={18} color={colors.textMuted} />
                      </View>
                    )}
                  </View>
                  <Text style={[styles.modalUserName, { color: colors.text }]} numberOfLines={1}>
                    {user?.full_name ?? 'Athlete'}
                  </Text>
                </View>
                <TouchableOpacity style={styles.modalDangerOption} onPress={handleUnfollowOnly} activeOpacity={0.7}>
                  <Text style={styles.modalDangerText}>Unfollow</Text>
                </TouchableOpacity>
                {isFollowingBack && (
                  <TouchableOpacity style={styles.modalDangerOption} onPress={handleUnfollowAndRemove} activeOpacity={0.7}>
                    <Text style={styles.modalDangerText}>Unfollow & Remove Follower</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.modalCancelOption} onPress={() => setShowUnfollowModal(false)} activeOpacity={0.7}>
                  <Text style={[styles.modalCancelText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 16 },
  loadingText: { fontFamily: FONTS.bodyBold, fontSize: 14 },
  emptyTitle: { fontFamily: FONTS.heading, fontSize: 22 },
  backPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: P.cta, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20,
  },
  backPillText: { fontFamily: FONTS.bodyBold, color: '#FFF', fontSize: 14 },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  headerBack: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },

  scroll: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40, flexGrow: 1 },

  heroCardWrap: {
    borderRadius: 24, marginTop: 16, marginBottom: 14,
    borderWidth: 1, borderColor: P.ctaDeep,
    overflow: 'hidden',
    shadowColor: P.ctaDeep, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18, shadowRadius: 16, elevation: 6,
  },
  heroCardOuter: { position: 'relative', borderRadius: 24, overflow: 'hidden' },
  heroCard: { padding: 20 },
  heroAvatarSection: { alignItems: 'center', marginBottom: 12 },
  heroAvatarWrap: { position: 'relative' },
  avatarRing: {
    width: 80, height: 80, borderRadius: 40,
    borderWidth: 2.5, overflow: 'hidden',
  },
  avatarImg: { width: '100%', height: '100%' },
  avatarPlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  tierBadgeWrap: { position: 'absolute', bottom: -1, right: -1 },
  tierBadge: {
    width: 24, height: 24, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2, borderColor: '#FFF',
  },
  heroInfoSection: { alignItems: 'center', marginBottom: 12 },
  heroName: { fontFamily: FONTS.heading, fontSize: 22, lineHeight: 26, textAlign: 'center' },
  leagueBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 4,
    borderRadius: 20, borderWidth: 1,
    marginTop: 6,
  },
  leagueBadgeText: {
    fontFamily: FONTS.bodyBold, fontSize: 12, letterSpacing: 0.5,
  },
  levelBadgeWrap: { position: 'absolute', top: 12, right: 12 },
  levelBadgeCircle: {
    paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 2, borderColor: '#FFF',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3, shadowRadius: 4, elevation: 4,
  },
  levelBadgeNumber: {
    fontFamily: FONTS.bodyBold, fontSize: 10, color: '#FFF',
    includeFontPadding: false,
  },

  followerRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 16,
  },
  followerItem: { alignItems: 'center', gap: 2 },
  followerCount: { fontFamily: FONTS.heading, fontSize: 18, lineHeight: 20 },
  followerLabel: { fontFamily: FONTS.bodyBold, fontSize: 10, letterSpacing: 0.3 },
  followerDot: { width: 4, height: 4, borderRadius: 2 },

  heroFollowRow: {
    marginTop: 14,
  },
  followBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#2596BE',
  },
  followingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  requestedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  followBtnText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13,
    color: '#FFF',
  },
  followActions: {
    flexDirection: 'row',
    gap: 8,
  },
  acceptBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#2596BE',
  },
  rejectBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },

  streakSection: { marginBottom: 24 },
  streakHeader: {
    flexDirection: 'row', alignItems: 'center',
    gap: 10, marginBottom: 10,
  },
  streakCount: { fontFamily: FONTS.bodyBold, fontSize: 15 },
  streakCol: { flexDirection: 'column', gap: 4 },
  dowRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 2 },
  dowLabel: { fontFamily: FONTS.bodyBold, fontSize: 9, letterSpacing: 0.3, textAlign: 'center', width: 36 },
  dayCardRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 2 },
  dayCard: {
    width: 36, height: 36, borderRadius: 8,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: 'transparent',
    position: 'relative',
  },
  dayNum: { fontFamily: FONTS.bodyBold, fontSize: 13 },
  dayCross: { position: 'absolute', top: 1, right: 1, zIndex: 1 },
  dayCheck: { position: 'absolute', top: 1, right: 1, zIndex: 1 },
  restDot: {
    position: 'absolute', top: 0, right: 0,
    width: 14, height: 14, borderRadius: 7,
    justifyContent: 'center', alignItems: 'center', zIndex: 1,
  },
  restLetter: { fontFamily: FONTS.bodyBold, color: '#FFF', fontSize: 7.5, lineHeight: 14, textAlign: 'center' },

  // Private locked card
  lockedCard: {
    borderRadius: 24, padding: 36,
    alignItems: 'center', gap: 12,
    borderWidth: 1,
    marginBottom: 24,
  },
  lockedTitle: { fontFamily: FONTS.heading, fontSize: 20 },
  lockedSub: { fontFamily: FONTS.body, fontSize: 13, color: 'rgba(255,255,255,0.5)', textAlign: 'center' },

  // (stats row removed)

  seeAllText: { fontFamily: FONTS.bodyBold, fontSize: 12, letterSpacing: 0.3 },
  splitsScroll: { marginBottom: 20, marginTop: -4 },
  splitCard: {
    width: 150, borderRadius: 18, padding: 12, marginRight: 12,
    borderWidth: 1,
  },
  splitImages: { flexDirection: 'row', gap: 4, marginBottom: 10 },
  splitImg: { width: 38, height: 38, borderRadius: 8, borderWidth: 1 },
  splitImgPlaceholder: { width: 38, height: 38, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  splitName: { fontFamily: FONTS.heading, fontSize: 14, marginBottom: 4 },
  splitMeta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  splitMetaText: { fontFamily: FONTS.body, fontSize: 10 },
  emptySplits: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderRadius: 18, borderWidth: 1, padding: 14, marginBottom: 20,
  },
  emptySplitsText: { fontFamily: FONTS.body, fontSize: 12 },

  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  sectionTitle: { fontFamily: FONTS.heading, fontSize: 16, letterSpacing: 0.5 },
  sectionLine: { flex: 1, height: 1 },

  metricsRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 12, marginHorizontal: 4, marginBottom: 24, borderTopWidth: 1, borderBottomWidth: 1 },
  metricItem: { alignItems: 'center', gap: 2 },
  metricVal: { fontFamily: FONTS.bodyBold, fontSize: 16 },
  metricLbl: { fontFamily: FONTS.body, fontSize: 11, letterSpacing: 0.3 },

  wCard: {
    borderRadius: 24, marginBottom: 14,
    borderWidth: 1, borderColor: P.ctaDeep,
    overflow: 'hidden',
    shadowColor: P.ctaDeep, shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16, shadowRadius: 16, elevation: 6,
  },
  wCardGradient: { padding: 12 },
  wCardRow: { flexDirection: 'row', alignItems: 'center' },
  wImgWrap: {
    width: 90, height: 110, borderRadius: 14,
    overflow: 'hidden', position: 'relative',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)',
  },
  wImg: { width: '100%', height: '100%' },
  wImgPlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  doneBadge: {
    position: 'absolute', top: 7, left: 7,
    backgroundColor: '#10B981',
    paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5,
  },
  doneBadgeText: { fontFamily: FONTS.bodyBold, color: '#FFF', fontSize: 7.5, letterSpacing: 0.5 },
  wInfo: { flex: 1, marginLeft: 14, justifyContent: 'center', flexShrink: 1 },
  wDate: { fontFamily: FONTS.body, fontSize: 10.5, color: 'rgba(255,255,255,0.72)', marginBottom: 3 },
  wTitle: { fontFamily: FONTS.heading, fontSize: 17, color: '#FFF', lineHeight: 20, marginBottom: 2 },
  wSplit: { fontFamily: FONTS.bodyBold, fontSize: 12, color: P.sun, marginBottom: 10, lineHeight: 16 },
  wStatsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  wStatItem: { alignItems: 'center' },
  wStatVal: { fontFamily: FONTS.bodyBold, fontSize: 14, color: '#FFF' },
  wStatLbl: { fontFamily: FONTS.body, fontSize: 9.5, color: 'rgba(255,255,255,0.72)', marginTop: 1 },
  wStatLine: { width: 1, height: 18, backgroundColor: 'rgba(255,255,255,0.18)' },

  emptyCard: {
    borderRadius: 24, padding: 36,
    alignItems: 'center', gap: 12,
    borderWidth: 1, borderColor: P.ctaDeep,
    shadowColor: P.ctaDeep, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12, shadowRadius: 8, elevation: 4,
  },
  emptyCardTitle: { fontFamily: FONTS.heading, color: '#FFF', fontSize: 20 },
  emptyCardSub: { fontFamily: FONTS.body, color: 'rgba(255,255,255,0.5)', fontSize: 13, textAlign: 'center' },

  // Unfollow/Cancel modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  unfollowSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 36,
    gap: 4,
  },
  modalUserRowCentered: {
    alignItems: 'center',
    gap: 10,
    marginBottom: 16,
    marginTop: 4,
  },
  avatarRingSmall: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    overflow: 'hidden',
  },
  avatarImgSmall: {
    width: '100%',
    height: '100%',
  },
  avatarPlaceholderSmall: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalUserName: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 16,
  },
  modalDangerOption: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  modalDangerText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 15,
    color: '#FF4B4B',
  },
  modalCancelOption: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  modalCancelText: {
    fontFamily: FONTS.body,
    fontSize: 14,
  },
});
