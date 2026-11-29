import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Image, Platform, ActivityIndicator,
  TextInput, Dimensions, Animated, Easing,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { optimizeImage } from '../../utils/imageOptimizer';
import XPBar, { getLeagueTier } from '../../components/ui/XPBar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { FONTS } from '../../constants/theme';
import { P } from '../../constants/homeTheme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import StreakIcon from '../../components/ui/StreakIcon';
import { CompleteSkeleton } from '../../components/ui/Skeleton';
import { API_URL } from '../../utils/api';
import { getToken } from '../../utils/tokenStorage';
import { formatDurationShort as formatDuration } from '../../utils/datetime';
import { useUnits } from '../../contexts/UnitContext';
import { formatWeight, formatWeightValue, formatRecordValue, weightUnit, formatHeight, heightUnit, formatBodyWeight, UnitSystem } from '../../utils/units';
import WorkoutMovementSummaryList from '../../components/workout/WorkoutMovementSummaryList';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ── Responsive helpers ──────────────────────────────────────────────────────
const BASE_W = 390;
const BASE_H = 844;
const s = (n: number) => Math.round((SCREEN_WIDTH / BASE_W) * n);
const vs = (n: number) => Math.round((SCREEN_HEIGHT / BASE_H) * n);
const fs = (n: number) => Math.round((Math.min(SCREEN_WIDTH, 500) / BASE_W) * n);



// ── Confetti Particle ───────────────────────────────────────────────────────
const PARTICLE_COLORS = ['#F7CB16', '#2596BE', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];
function ConfettiParticle({ delay, color, startX }: { delay: number; color: string; startX: number }) {
  const fall = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(fall, { toValue: 1, duration: 2200, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.sequence([
          Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0, duration: 2000, useNativeDriver: true }),
        ]),
      ]).start();
    }, delay);
    return () => clearTimeout(timer);
  }, []);

  // Straight top-to-bottom fall (no sideways sway).
  const translateY = fall.interpolate({ inputRange: [0, 1], outputRange: [-20, vs(180)] });
  const size = s(4 + Math.random() * 4);

  return (
    <Animated.View
      style={{
        position: 'absolute',
        top: vs(10),
        left: startX,
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: color,
        opacity,
        transform: [{ translateY }],
      }}
    />
  );
}

// ── Bento Tile ──────────────────────────────────────────────────────────────
function BentoTile({
  icon, iconColor, label, value, sub, colors, isDark,
}: {
  icon: string; iconColor: string; label: string; value: string;
  sub: string; colors: any; isDark: boolean;
}) {
  const tileWidth = (SCREEN_WIDTH - s(32) - s(12)) / 2;

  return (
    <View
      style={[
        bentoStyles.tile,
        {
          width: tileWidth,
          backgroundColor: isDark ? '#0D0D0D' : '#FFFFFF',
          borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)',
        },
      ]}
    >
      <View style={[bentoStyles.tileIconBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : `${iconColor}18` }]}>
        <Ionicons name={icon as any} size={fs(18)} color={iconColor} />
      </View>
      <Text style={[bentoStyles.tileLabel, { color: isDark ? 'rgba(241,245,249,0.45)' : '#94A3B8' }]}>{label}</Text>
      <Text style={[bentoStyles.tileValue, { color: isDark ? '#F1F5F9' : '#0F1923', fontSize: fs(20) }]}>
        {value}
      </Text>
      <Text style={[bentoStyles.tileSub, { color: isDark ? 'rgba(241,245,249,0.30)' : '#94A3B8' }]}>{sub}</Text>
    </View>
  );
}

function formatTime(sec: number) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}


// ═════════════════════════════════════════════════════════════════════════════
// MAIN SCREEN
// ═════════════════════════════════════════════════════════════════════════════
export default function WorkoutCompleteScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();
  const { unitSystem } = useUnits();
  const params = useLocalSearchParams();

  const workoutId = params.id as string;
  const duration = parseInt(params.duration as string || '0');
  const volume = parseFloat(params.volume as string || '0');
  const rest = parseInt(params.rest as string || '0');

  const [weight, setWeight] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [workout, setWorkout] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [newStreak, setNewStreak] = useState<number | null>(null);
  const [showStreakOverlay, setShowStreakOverlay] = useState(false);
  const [earnedXP, setEarnedXP] = useState(0);
  const [newLevel, setNewLevel] = useState<number | null>(null);
  const [leveledUp, setLeveledUp] = useState(false);
  const [displayedXP, setDisplayedXP] = useState(0);
  // XP increase animation bounds (xp-in-level). Same XPBar as Profile/Leaderboard.
  const [xpStartInLevel, setXpStartInLevel] = useState(0);
  const [xpEndInLevel, setXpEndInLevel] = useState(0);
  const [xpLevelForBar, setXpLevelForBar] = useState(1);
  const [leagueTier, setLeagueTier] = useState<string>('Bronze');

  // League icons — same set as Leaderboard tiers.
  const LEAGUE_ICONS: Record<string, string> = {
    Bronze: 'shield',
    Silver: 'shield-half-full',
    Gold: 'trophy',
    Platinum: 'diamond-stone',
    Diamond: 'diamond',
    Master: 'crown',
    Grandmaster: 'crown-outline',
    Elite: 'sword-cross',
    Champion: 'fire',
    Legend: 'star-four-points',
  };
  const activeTier = getLeagueTier(leagueTier);
  const activeTierIcon = LEAGUE_ICONS[activeTier.name] ?? 'shield';

  // ── Hero animations (text fade only — trophy/muscle art removed) ──
  const heroOpacity = useRef(new Animated.Value(0)).current;
  const xpFadeAnim = useRef(new Animated.Value(0)).current;
  const xpFloatAnim = useRef(new Animated.Value(0)).current; // 0=bottom 1=floated-up

  useEffect(() => {
    Animated.timing(heroOpacity, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, []);

  // ── XP counter animation ──
  useEffect(() => {
    if (earnedXP <= 0) return;
    const duration = 1200;
    const startTime = Date.now();
    let raf: number;
    const tick = () => {
      const elapsed = Date.now() - startTime;
      const t = Math.min(elapsed / duration, 1);
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setDisplayedXP(Math.round(eased * earnedXP));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [earnedXP]);

  useEffect(() => { fetchWorkout(); const t = setTimeout(fetchWorkout, 4000); return () => clearTimeout(t); }, []);

  const animateXpCardIn = () => {
    Animated.timing(xpFadeAnim, { toValue: 1, duration: 400, useNativeDriver: false }).start();
    xpFloatAnim.setValue(0);
    Animated.sequence([
      Animated.timing(xpFloatAnim, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(xpFloatAnim, { toValue: 1.5, duration: 600, useNativeDriver: true }),
    ]).start();
  };

  const resolveXpFromProfile = async () => {
    try {
      const token = await getToken();
      const headers = { Authorization: `Bearer ${token}` };
      const [profileRes, xpLogRes] = await Promise.all([
        axios.get(`${API_URL}/profile`, { headers }).catch(() => null),
        axios.get(`${API_URL}/leaderboard/xp-log`, { headers }).catch(() => null),
      ]);
      const totalXp = Number(profileRes?.data?.total_xp) || 0;
      const level = Number(profileRes?.data?.level) || 1;
      const tierFromProfile = (profileRes?.data?.league_tier as string) || '';
      if (tierFromProfile) setLeagueTier(tierFromProfile);
      const latestTx = Array.isArray(xpLogRes?.data) ? xpLogRes.data[0] : null;
      const txAmount = Number(latestTx?.amount) || 0;
      const txAt = latestTx?.created_at ? new Date(latestTx.created_at).getTime() : 0;
      const isRecentWorkoutTx =
        latestTx?.reason === 'Completed workout' && txAmount > 0 && (Date.now() - txAt) < 15 * 60 * 1000;

      if (isRecentWorkoutTx) {
        const beforeTotal = Math.max(0, totalXp - txAmount);
        // Handle level-up crossing: clamp start/end into current level window for the shared XPBar.
        const xpForLevel = Math.max(1, level) * 2000;
        const endInLevel = totalXp % xpForLevel;
        const leveled = totalXp >= xpForLevel && beforeTotal < Math.floor(totalXp / xpForLevel) * xpForLevel;
        const startInLevel = leveled ? 0 : Math.max(0, beforeTotal % xpForLevel);
        setEarnedXP(txAmount);
        setNewLevel(level);
        setLeveledUp(leveled || (Number(profileRes?.data?.level) || 1) > 1 && endInLevel < startInLevel);
        setXpLevelForBar(level);
        setXpStartInLevel(startInLevel);
        setXpEndInLevel(endInLevel);
        animateXpCardIn();
      } else if (totalXp > 0) {
        // No fresh workout TX (e.g. background job still pending) — show current progress without increase.
        const xpForLevel = Math.max(1, level) * 2000;
        const inLevel = totalXp % xpForLevel;
        setXpLevelForBar(level);
        setNewLevel(level);
        setXpStartInLevel(inLevel);
        setXpEndInLevel(inLevel);
        Animated.timing(xpFadeAnim, { toValue: 1, duration: 400, useNativeDriver: false }).start();
      }
    } catch {
      // Silent — XP card simply stays hidden / shows current progress
    }
  };

  const fetchWorkout = async () => {
    try {
      const token = await getToken();
      const response = await axios.get(`${API_URL}/daily/workouts/${workoutId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setWorkout(response.data);
      if (response.data.post_workout_weight) setWeight(String(response.data.post_workout_weight));
      // Only show streak overlay on the first load (not re-fetch), and only if workout just completed
      const streakVal = response.data.streak_at_completion ?? response.data.new_streak;
      if (streakVal >= 1) {
        setNewStreak(streakVal);
      }
      resolveXpFromProfile();
    } catch (err) {
      console.error('Error fetching workout summary:', err);
    } finally {
      setLoading(false);
    }
  };

  // ── Photo pickers ──
  const pickPhotos = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.7,
    });
    if (!result.canceled) {
      const newPhotos = result.assets.map(a => a.uri);
      setPhotos(prev => [...prev, ...newPhotos].slice(0, 10));
    }
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      showToast('Camera permission is required to take photos', 'error');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      quality: 0.7,
      allowsEditing: false,
    });
    if (!result.canceled && result.assets?.[0]) {
      setPhotos(prev => [...prev, result.assets[0].uri].slice(0, 10));
    }
  };

  const removePhoto = (index: number) => {
    setPhotos(prev => prev.filter((_, i) => i !== index));
  };

  const handleFinalSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const token = await getToken();

      if (photos.length > 0) {
        showToast(`Uploading ${photos.length} photos...`, 'info');
        const results = await Promise.allSettled(
          photos.map(async (uri, index) => {
            const optimizedUri = await optimizeImage(uri, 'workout');
            const formData = new FormData();
            if (Platform.OS === 'web') {
              const response = await fetch(optimizedUri);
              const blob = await response.blob();
              formData.append('photos', blob, `photo_${Date.now()}_${index}.jpg`);
            } else {
              const name = optimizedUri.split('/').pop() || `photo_${index}.jpg`;
              const match = /\.(\w+)$/.exec(name);
              const type = match ? `image/${match[1]}` : 'image/jpeg';
              formData.append('photos', {
                uri: Platform.OS === 'android' ? optimizedUri : optimizedUri.replace('file://', ''),
                name,
                type,
              } as any);
            }
            return await axios.post(`${API_URL}/daily/workouts/${workoutId}/photos`, formData, {
              headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
              timeout: 30000,
            });
          })
        );
        const succeeded = results.filter(r => r.status === 'fulfilled').length;
        const failed = results.filter(r => r.status === 'rejected').length;
        if (failed === 0) showToast('All photos uploaded successfully!');
        else if (succeeded > 0) showToast(`Uploaded ${succeeded}/${photos.length} photos. ${failed} failed.`, 'warning');
        else showToast('Failed to upload photos', 'error');
      }

      const payload: any = {
        total_duration_seconds: duration,
        total_volume: volume,
      };
      if (weight.trim()) {
        const parsedWeight = parseFloat(weight);
        if (!isNaN(parsedWeight)) payload.post_workout_weight = parsedWeight;
      }

      const completeRes = await axios.patch(`${API_URL}/daily/workouts/${workoutId}/complete`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setWorkout(completeRes.data);

      // ─── XP: prefer synchronous backend values when present, else re-resolve from profile/xp-log ───
      const xpAmount = Number(completeRes.data.earned_xp) || 0;
      if (completeRes.data.league_tier) setLeagueTier(completeRes.data.league_tier);
      if (xpAmount > 0) {
        const lvl = Number(completeRes.data.new_level) || xpLevelForBar;
        const xpForLevel = Math.max(1, lvl) * 2000;
        setEarnedXP(xpAmount);
        setNewLevel(completeRes.data.new_level || lvl);
        setLeveledUp(!!completeRes.data.leveled_up);
        setXpLevelForBar(lvl);
        if (completeRes.data.new_total_xp !== undefined) {
          const newTotal = Number(completeRes.data.new_total_xp) || 0;
          const beforeTotal = Math.max(0, newTotal - xpAmount);
          setXpEndInLevel(newTotal % xpForLevel);
          setXpStartInLevel(beforeTotal % xpForLevel);
        } else {
          // Fall back to full-bar sweep when backend doesn't supply before/after totals.
          setXpStartInLevel(0);
          setXpEndInLevel(xpForLevel > 0 ? xpForLevel : 0);
        }
        animateXpCardIn();
        AsyncStorage.setItem('pendingXPModal', JSON.stringify({
          earned_xp: xpAmount,
          new_level: completeRes.data.new_level,
          leveled_up: !!completeRes.data.leveled_up,
        })).catch(() => {});
      } else {
        // Second PATCH is idempotent (no new XP) — refresh increase animation from xp-log/profile.
        resolveXpFromProfile();
      }

      const rawStreak = completeRes.data.new_streak;
      if (rawStreak !== undefined && rawStreak !== null) {
        const streakNum = Number(rawStreak);
        setNewStreak(streakNum);
        if (streakNum >= 1) {
          setShowStreakOverlay(true);
          // Auto-dismiss after 3.5 s
          setTimeout(() => setShowStreakOverlay(false), 3500);
        }
      }

      showToast('Workout finalized! Great job!');

      setTimeout(() => {
        router.replace('/(tabs)/daily');
        // Trigger AI report after navigation — gives backend time to fully finalize
        setTimeout(() => {
          axios.post(`${API_URL}/daily/workouts/${workoutId}/generate-report`, {}, {
            headers: { Authorization: `Bearer ${token}` }
          }).catch(() => {});
        }, 3000);
      }, 1500);
    } catch (err: any) {
      console.error('Error saving final metrics:', err);
      showToast(err.response?.data?.error || 'Failed to update metrics', 'error');
    } finally {
      setSaving(false);
    }
  };

  // ── Computed stats ──
  const displayDuration = Number(workout?.total_duration_seconds) || duration || 0;
  const displayVolume   = Number(workout?.total_volume) || volume || 0;
  const caloriesBurned  = Number(workout?.calories_burned) || 0;

  const totalSets = useMemo(() => {
    if (workout?.total_sets) return workout.total_sets;
    return workout?.exercises?.reduce((acc: number, ex: any) =>
      acc + (ex.sets?.filter((s: any) => !s.is_skipped).length || 0), 0) || 0;
  }, [workout]);

  // Active time = sum of all per-set durations (non-skipped). Verified: ACTIVE = Σ set time.
  // Rest time = total - active (computed, never stored). Verified: REST = TOTAL − ACTIVE.
  const displayActive = useMemo(() => {
    if (!workout?.exercises?.length) {
      return Math.max(0, displayDuration - (workout?.total_rest_seconds || rest || 0));
    }
    const setTime = workout.exercises.reduce((acc: number, ex: any) => {
      if (ex?.is_skipped) return acc;
      const exTime = (ex.sets || [])
        .filter((s: any) => !s?.is_skipped)
        .reduce((sum: number, s: any) => sum + (Number(s?.duration_seconds) || 0), 0);
      return acc + exTime;
    }, 0);
    // Clamp so ACTIVE + REST always equals TOTAL, even with clock drift.
    return Math.min(Math.max(0, Math.round(setTime)), Math.max(0, displayDuration));
  }, [workout, displayDuration, rest]);

  // Rest time = total duration - active time (computed, not stored field)
  const displayRest = useMemo(
    () => Math.max(0, Math.round(displayDuration) - displayActive),
    [displayDuration, displayActive]
  );

  const exerciseStats = useMemo(() => {
    if (!workout?.exercises) return { total: 0, completed: 0, skipped: 0 };
    const total = workout.exercises.length;
    const skipped = workout.exercises.filter((e: any) => e.is_skipped).length;
    const completed = workout.exercises.filter((e: any) => e.is_completed && !e.is_skipped).length;
    return { total, completed, skipped };
  }, [workout]);

  const bestSet = useMemo(() => {
    if (!workout?.exercises) return null;
    let best: any = null;
    for (const ex of workout.exercises) {
      if (ex.is_skipped) continue;
      const isBodyweight = ex.equipment?.toLowerCase() === 'body weight';
      for (const set of (ex.sets || [])) {
        if (set.is_skipped) continue;
        const w = parseFloat(set.weight) || 0;
        const r = parseInt(set.reps) || 0;
        if (isBodyweight) {
          if (!best || (best.isBodyweight && r > best.r)) {
            best = { w: 0, r, name: ex.name, isBodyweight: true };
          }
        } else {
          if (!best || (!best.isBodyweight && (w * r) > (best.w * best.r))) {
            best = { w, r, name: ex.name, isBodyweight: false };
          }
        }
      }
    }
    return best;
  }, [workout]);

  const avgRating = useMemo(() => {
    if (!workout?.exercises) return null;
    const ratings = workout.exercises
      .map((e: any) => e.rating)
      .filter((r: any) => r !== null && r !== undefined);
    if (ratings.length === 0) return null;
    return (ratings.reduce((a: number, b: number) => a + b, 0) / ratings.length).toFixed(1);
  }, [workout]);

  // ── Confetti particles ──
  const confettiParticles = useMemo(() =>
    Array.from({ length: 20 }, (_, i) => ({
      id: i,
      delay: Math.random() * 800,
      color: PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)],
      startX: Math.random() * SCREEN_WIDTH,
    })),
    []
  );

  if (loading) return <CompleteSkeleton />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        contentContainerStyle={[st.scrollContent, { paddingBottom: vs(150) + Math.max(insets.bottom, 12) }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ═══ HERO SECTION (trophy removed, person art kept right) ═══ */}
        <View style={[st.heroWrap, { height: vs(260) + insets.top }]}>
          <LinearGradient colors={['#065F46', '#059669']} style={StyleSheet.absoluteFill} />

          <Image
            source={require('../../assets/coach/fit-cartoon-character-training.png')}
            style={[st.heroImage, { width: s(200), height: vs(280), bottom: vs(-30) }]}
            resizeMode="contain"
          />

          {/* Confetti */}
          {confettiParticles.map(p => (
            <ConfettiParticle key={p.id} delay={p.delay} color={p.color} startX={p.startX} />
          ))}

          <View style={[st.heroContent, { paddingTop: insets.top + vs(16) }]}>
            <Animated.View style={{ opacity: heroOpacity }}>
              <Text style={[st.heroTitle, { fontSize: fs(30), color: '#FFF' }]}>
                Workout Complete!
              </Text>
              <Text style={[st.heroSub, { fontSize: fs(14), color: 'rgba(255,255,255,0.85)' }]}>
                Keep pushing, every rep counts.
              </Text>
              {workout?.title && (
                <View style={[st.heroPill, { backgroundColor: 'rgba(255,255,255,0.2)' }]}>
                  <Text style={[st.heroPillText, { fontSize: fs(11), color: 'rgba(255,255,255,0.9)' }]}>
                    {workout.title}
                  </Text>
                </View>
              )}
            </Animated.View>
          </View>
        </View>

        {/* ═══ XP CARD — same XPBar as Profile / Leaderboard, with increase animation ═══ */}
        {(earnedXP > 0 || xpEndInLevel > 0 || xpLevelForBar > 1) && (
          <Animated.View style={[
            st.xpContainer,
            { opacity: xpFadeAnim.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }), transform: [{ scale: xpFadeAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] },
          ]}>
            <View style={[st.xpCard, { backgroundColor: isDark ? '#0D0D0D' : '#FFFFFF', borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.06)' }]}>
              <View style={st.xpRow}>
                <LinearGradient
                  colors={activeTier.gradient}
                  style={[st.xpIconBox, { padding: 0, overflow: 'hidden' }]}
                >
                  <MaterialCommunityIcons
                    name={activeTierIcon as any}
                    size={fs(22)}
                    color={activeTier.textDark ? '#021518' : '#FFF'}
                  />
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={[st.xpLabel, { color: isDark ? 'rgba(241,245,249,0.45)' : '#94A3B8' }]}>
                    {activeTier.name.toUpperCase()} LEAGUE • XP EARNED
                  </Text>
                  <Text style={[st.xpValue, { color: activeTier.color }]}>+{displayedXP.toLocaleString()}</Text>
                </View>
              </View>
              {/* Shared XP progress bar — league colors, animates start → end to show the increase */}
              <XPBar
                level={xpLevelForBar}
                currentXp={xpEndInLevel}
                startXp={xpStartInLevel}
                animationDuration={1500}
                leagueTier={activeTier.name}
              />
              {/* Streak bonus row */}
              {newStreak !== null && newStreak >= 1 && (
                <View style={st.xpStreakRow}>
                  <Ionicons name="flame" size={fs(13)} color="#FF9F43" />
                  <Text style={[st.xpStreakText, { color: isDark ? 'rgba(241,245,249,0.55)' : '#94A3B8', fontSize: fs(12) }]}>
                    {newStreak}-day streak active  •  +{newStreak * 3} XP bonus
                  </Text>
                </View>
              )}
            </View>
          </Animated.View>
        )}

        {/* ═══ BENTO GRID ═══ */}
        <View style={[st.bentoContainer, { paddingHorizontal: s(16) }]}>
          {/* Floating +XP chip above session summary */}
          {earnedXP > 0 && (
            <Animated.View
              style={[
                st.xpFloatChip,
                {
                  opacity: xpFloatAnim.interpolate({ inputRange: [0, 0.3, 1, 1.5], outputRange: [0, 1, 1, 0] }),
                  transform: [{ translateY: xpFloatAnim.interpolate({ inputRange: [0, 1, 1.5], outputRange: [0, -28, -52] }) }],
                },
              ]}
            >
              <MaterialCommunityIcons name={activeTierIcon as any} size={fs(13)} color={activeTier.color} />
              <Text style={[st.xpFloatText, { color: activeTier.color, fontSize: fs(13) }]}>+{earnedXP.toLocaleString()} XP</Text>
            </Animated.View>
          )}
          <Text style={[st.sectionLabel, { color: colors.text, fontSize: fs(18) }]}>Session Summary</Text>
          <View style={st.bentoGrid}>
          <BentoTile icon="time-outline" iconColor="#2596BE" label="DURATION" value={formatDuration(displayDuration)} sub="Total session" colors={colors} isDark={isDark} />
            <BentoTile icon="stopwatch-outline" iconColor="#00C9C8" label="ACTIVE TIME" value={formatDuration(displayActive)} sub="Set workout time" colors={colors} isDark={isDark} />
            <BentoTile icon="hourglass-outline" iconColor="#F59E0B" label="REST TIME" value={formatDuration(displayRest)} sub="Duration − active" colors={colors} isDark={isDark} />
            <BentoTile icon="flame-outline" iconColor="#EF4444" label="CALORIES" value={`${caloriesBurned}`} sub="Est. kcal burn" colors={colors} isDark={isDark} />
            {/* volume already stored in user's unit — no formatWeightValue conversion */}
            <BentoTile icon="barbell-outline" iconColor="#10B981" label="TOTAL VOLUME" value={`${Math.round(displayVolume)} ${weightUnit(unitSystem)}`} sub="Weight lifted" colors={colors} isDark={isDark} />
            <BentoTile icon="layers-outline" iconColor="#8B5CF6" label="TOTAL SETS" value={`${totalSets}`} sub="Completed" colors={colors} isDark={isDark} />
            <BentoTile icon="fitness-outline" iconColor="#2596BE" label="EXERCISES" value={`${exerciseStats.completed}/${exerciseStats.total}`} sub={exerciseStats.skipped > 0 ? `${exerciseStats.skipped} skipped` : 'All completed'} colors={colors} isDark={isDark} />
            {bestSet && (
              <BentoTile
                icon="trophy-outline"
                iconColor="#FBBF24"
                label="BEST SET"
                value={bestSet.isBodyweight ? `${bestSet.r} reps BW` : `${Math.round(bestSet.w)} ${weightUnit(unitSystem)} × ${bestSet.r}`}
                sub={bestSet.name}
                colors={colors}
                isDark={isDark}
              />
            )}
            {avgRating !== null && (
              <BentoTile icon="star-outline" iconColor="#F59E0B" label="AVG RATING" value={`${avgRating}/10`} sub="Effort rating" colors={colors} isDark={isDark} />
            )}
          </View>

        </View>

        {/* ═══ MOVEMENT SUMMARY ═══ */}
        {workout?.exercises?.length > 0 && (
          <WorkoutMovementSummaryList
            exercises={workout.exercises}
            title="Movement Summary"
            containerStyle={{ marginTop: vs(8) }}
          />
        )}

        {/* Reopen padded container for remaining sections */}
        <View style={{ paddingHorizontal: s(16) }}>

          {/* ═══ BODY WEIGHT ═══ */}
          <View style={[st.weightCard, { backgroundColor: isDark ? '#0D0D0D' : '#FEF3C7', borderColor: isDark ? 'rgba(255,255,255,0.07)' : 'transparent', borderWidth: isDark ? 1 : 0 }]}>
            <View style={st.weightCardTop}>
              <View style={[st.weightIconBox, { backgroundColor: isDark ? 'rgba(217,119,6,0.15)' : 'rgba(120,53,15,0.15)' }]}>
                <Ionicons name="scale-outline" size={fs(20)} color={isDark ? '#F59E0B' : '#78350F'} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.weightTitle, { color: isDark ? colors.text : '#78350F', fontSize: fs(16) }]}>Post-Workout Weight</Text>
                <Text style={[st.weightSub, { color: isDark ? colors.textMuted : 'rgba(120,53,15,0.75)', fontSize: fs(11) }]}>Track your body weight over time</Text>
              </View>
            </View>
            <View style={[st.weightInputWrap, { backgroundColor: isDark ? colors.inputBg : 'rgba(255,255,255,0.45)', borderColor: isDark ? colors.border : 'rgba(255,255,255,0.7)' }]}>
              <TextInput
                style={[st.weightInput, { color: isDark ? colors.text : '#78350F', fontSize: fs(24), height: vs(56), paddingVertical: 0, textAlignVertical: 'center' }]}
                placeholder="e.g. 75.5"
                placeholderTextColor={isDark ? colors.textDim : 'rgba(120,53,15,0.45)'}
                keyboardType="decimal-pad"
                value={weight}
                onChangeText={setWeight}
              />
              <View style={[st.weightUnit, { backgroundColor: isDark ? 'rgba(217,119,6,0.12)' : 'rgba(120,53,15,0.12)', height: vs(56) }]}>
                <Text style={[st.weightUnitText, { color: isDark ? '#F59E0B' : '#92400E', fontSize: fs(14) }]}>{weightUnit(unitSystem)}</Text>
              </View>
            </View>
            {!!weight && (
              <Text style={[st.weightHint, { color: isDark ? '#F59E0B' : '#92400E', fontSize: fs(12) }]}>
                Logged: <Text style={{ fontFamily: FONTS.bodyBold }}>{formatBodyWeight(Number(weight), unitSystem)}</Text> ✓
              </Text>
            )}
          </View>

          {/* ═══ SESSION PHOTOS ═══ */}
          <View style={[st.photoSection, { backgroundColor: isDark ? '#0D0D0D' : colors.card, borderColor: isDark ? 'rgba(255,255,255,0.07)' : colors.border }]}>
            <View style={st.photoHeader}>
              <View style={[st.photoIconBox, { backgroundColor: 'rgba(37,150,190,0.12)' }]}>
                <Ionicons name="camera" size={fs(18)} color={P.cta} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[st.photoTitle, { color: colors.text, fontSize: fs(16) }]}>Session Photos</Text>
                <Text style={[st.photoSub, { color: colors.textMuted, fontSize: fs(11) }]}>Show off those gains! ({photos.length}/10)</Text>
              </View>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={st.photoList}>
              {photos.map((uri, idx) => (
                <View key={idx} style={[st.photoWrap, { width: s(90), height: s(120) }]}>
                  <Image source={{ uri }} style={st.photo} />
                  <TouchableOpacity style={st.removeBtn} onPress={() => removePhoto(idx)}>
                    <Ionicons name="close" size={fs(11)} color="#FFF" />
                  </TouchableOpacity>
                </View>
              ))}
              {photos.length < 10 && (
                <View style={{ gap: s(8), flexDirection: 'row' }}>
                  {/* Camera button */}
                  <TouchableOpacity
                    style={[st.addPhotoBtn, { width: s(90), height: s(120), backgroundColor: isDark ? colors.inputBg : 'rgba(37,150,190,0.06)', borderColor: isDark ? colors.border : 'rgba(37,150,190,0.25)' }]}
                    onPress={takePhoto}
                  >
                    <View style={[st.addPhotoBtnIconCircle, { backgroundColor: isDark ? 'rgba(37,150,190,0.15)' : 'rgba(37,150,190,0.12)' }]}>
                      <Ionicons name="camera-outline" size={fs(22)} color={P.cta} />
                    </View>
                    <Text style={[st.addPhotoBtnLabel, { color: isDark ? colors.textMuted : P.ctaDark, fontSize: fs(10) }]}>Camera</Text>
                  </TouchableOpacity>
                  {/* Gallery button */}
                  <TouchableOpacity
                    style={[st.addPhotoBtn, { width: s(90), height: s(120), backgroundColor: isDark ? colors.inputBg : 'rgba(139,92,246,0.06)', borderColor: isDark ? colors.border : 'rgba(139,92,246,0.25)' }]}
                    onPress={pickPhotos}
                  >
                    <View style={[st.addPhotoBtnIconCircle, { backgroundColor: isDark ? 'rgba(139,92,246,0.15)' : 'rgba(139,92,246,0.12)' }]}>
                      <Ionicons name="images-outline" size={fs(22)} color="#8B5CF6" />
                    </View>
                    <Text style={[st.addPhotoBtnLabel, { color: isDark ? colors.textMuted : '#6D28D9', fontSize: fs(10) }]}>Gallery</Text>
                  </TouchableOpacity>
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </ScrollView>

      {/* ═══ STICKY FOOTER ═══ */}
      <View style={[st.footer, { backgroundColor: colors.bg, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) + vs(12) }]}>
        <TouchableOpacity style={st.saveFooterBtn} onPress={handleFinalSave} disabled={saving}>
          <LinearGradient colors={isDark ? [colors.primary, colors.primaryDark] : [P.cta, P.ctaDark]} style={[st.saveBtnGradient, { height: vs(58) }]}>
            {saving ? <ActivityIndicator color="#FFF" /> : (
              <>
                <Ionicons name="checkmark-done" size={fs(20)} color="#FFF" />
                <Text style={[st.saveBtnText, { fontSize: fs(14) }]}>SAVE & FINISH</Text>
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
        <TouchableOpacity style={st.skipLink} onPress={() => router.replace('/(tabs)/daily')} disabled={saving}>
          <Text style={[st.skipLinkText, { color: colors.textMuted, fontSize: fs(13) }]}>I'll do this later</Text>
        </TouchableOpacity>
      </View>

      {/* ═══ STREAK OVERLAY ═══ */}
      {showStreakOverlay && newStreak !== null && newStreak >= 1 && (
        <TouchableOpacity
          activeOpacity={1}
          style={st.streakOverlay}
          onPress={() => setShowStreakOverlay(false)}
        >
          <LinearGradient colors={['rgba(0,0,0,0.82)', 'rgba(0,0,0,0.96)']} style={StyleSheet.absoluteFill} />
          <Animated.View style={st.streakPopup}>
            <StreakIcon streak={newStreak} size={s(120)} />
            <Text style={[st.streakPopupTitle, { fontSize: fs(34) }]}>STREAK UP!</Text>
            <Text style={[st.streakPopupSub, { fontSize: fs(15) }]}>
              {newStreak} day streak — consistency is key!
            </Text>
            <Text style={[st.streakPopupSub, { fontSize: fs(12), marginTop: vs(8), opacity: 0.55 }]}>
              Tap anywhere to continue
            </Text>
          </Animated.View>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════════════════════════════

const st = StyleSheet.create({
  scrollContent: { flexGrow: 1 },

  // ── Hero (trophy removed, person art kept on the right) ──
  heroWrap: {
    position: 'relative',
    borderBottomLeftRadius: s(24),
    borderBottomRightRadius: s(24),
    overflow: 'hidden',
  },
  heroImage: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  heroContent: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingLeft: s(20),
    paddingRight: s(20),
    zIndex: 3,
  },
  heroTitle: {
    fontFamily: FONTS.heading,
    marginBottom: vs(4),
  },
  heroSub: {
    fontFamily: FONTS.body,
    marginBottom: vs(8),
  },
  heroPill: {
    paddingHorizontal: s(14),
    paddingVertical: vs(4),
    borderRadius: s(20),
    marginTop: vs(4),
    alignSelf: 'flex-start',
  },
  heroPillText: {
    fontFamily: FONTS.bodySemiBold,
  },

  // ── XP card (unified with Profile / Leaderboard XPBar) ──
  xpContainer: {
    paddingHorizontal: s(16),
    marginTop: vs(16),
    marginBottom: vs(4),
  },
  xpCard: {
    borderRadius: s(18),
    padding: s(16),
    borderWidth: 1,
    overflow: 'hidden',
  },
  xpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(14),
  },
  xpIconBox: {
    width: s(44),
    height: s(44),
    borderRadius: s(12),
    backgroundColor: 'rgba(251,191,36,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  xpLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: fs(10),
    letterSpacing: 1.2,
    marginBottom: vs(2),
  },
  xpValue: {
    fontFamily: FONTS.heading,
    fontSize: fs(28),
  },
  levelUpBadge: {
    backgroundColor: 'rgba(251,191,36,0.2)',
    paddingHorizontal: s(12),
    paddingVertical: vs(6),
    borderRadius: s(10),
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.4)',
  },
  levelUpText: {
    fontFamily: FONTS.bodyBold,
    fontSize: fs(12),
    color: '#FBBF24',
  },
  xpStreakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(6),
    marginTop: vs(10),
  },
  xpStreakText: {
    fontFamily: FONTS.body,
  },
  xpFloatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: s(6),
    backgroundColor: 'rgba(251,191,36,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(251,191,36,0.35)',
    paddingHorizontal: s(12),
    paddingVertical: vs(6),
    borderRadius: s(20),
    marginBottom: vs(8),
  },
  xpFloatText: {
    fontFamily: FONTS.bodyBold,
    color: '#B45309',
  },

  // ── Bento ──
  bentoContainer: {
    paddingTop: vs(16),
    gap: vs(10),
  },
  sectionLabel: {
    fontFamily: FONTS.heading,
    marginBottom: vs(6),
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: s(12),
  },

  // ── Weight ──
  weightCard: {
    borderRadius: s(20),
    padding: s(16),
    marginTop: vs(20),
  },
  weightCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: s(12),
    marginBottom: vs(12),
  },
  weightIconBox: {
    width: s(38),
    height: s(38),
    borderRadius: s(12),
    justifyContent: 'center',
    alignItems: 'center',
  },
  weightTitle: {
    fontFamily: FONTS.heading,
    marginBottom: vs(2),
  },
  weightSub: {
    fontFamily: FONTS.body,
    lineHeight: vs(16),
  },
  weightInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: s(14),
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  weightInput: {
    flex: 1,
    paddingHorizontal: s(16),
    fontFamily: FONTS.heading,
  },
  weightUnit: {
    width: s(48),
    justifyContent: 'center',
    alignItems: 'center',
  },
  weightUnitText: {
    fontFamily: FONTS.bodyBold,
  },
  weightHint: {
    marginTop: vs(8),
    fontFamily: FONTS.body,
    textAlign: 'center',
  },

  // ── Photos ──
  photoSection: {
    borderRadius: s(20),
    padding: s(16),
    borderWidth: 1,
    marginTop: vs(20),
  },
  photoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(12),
    marginBottom: vs(14),
  },
  photoIconBox: {
    width: s(38),
    height: s(38),
    borderRadius: s(12),
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoTitle: {
    fontFamily: FONTS.heading,
  },
  photoSub: {
    fontFamily: FONTS.body,
    marginTop: vs(2),
  },
  photoList: {
    gap: s(10),
    alignItems: 'center',
  },
  photoWrap: {
    borderRadius: s(14),
    overflow: 'hidden',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  removeBtn: {
    position: 'absolute',
    top: s(5),
    right: s(5),
    width: s(20),
    height: s(20),
    borderRadius: s(10),
    backgroundColor: 'rgba(224,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPhotoBtn: {
    borderRadius: s(14),
    borderStyle: 'dashed',
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    gap: vs(6),
  },
  addPhotoBtnIconCircle: {
    width: s(40),
    height: s(40),
    borderRadius: s(20),
    justifyContent: 'center',
    alignItems: 'center',
  },
  addPhotoBtnLabel: {
    fontFamily: FONTS.bodySemiBold,
  },

  // ── Footer ──
  footer: {
    paddingHorizontal: s(20),
    paddingTop: vs(12),
    gap: vs(10),
    borderTopWidth: 1,
  },
  saveFooterBtn: {
    borderRadius: s(18),
    overflow: 'hidden',
  },
  saveBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: s(10),
  },
  saveBtnText: {
    fontFamily: FONTS.bodyBold,
    color: '#FFF',
    letterSpacing: 1,
  },
  skipLink: {
    alignItems: 'center',
    paddingVertical: vs(8),
  },
  skipLinkText: {
    fontFamily: FONTS.body,
    textDecorationLine: 'underline',
  },

  // ── Streak overlay ──
  streakOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    zIndex: 100,
    justifyContent: 'center',
    alignItems: 'center',
  },
  streakPopup: {
    alignItems: 'center',
    gap: vs(8),
  },
  streakPopupTitle: {
    fontFamily: FONTS.heading,
    color: '#FFF',
    letterSpacing: 2,
    marginTop: vs(16),
  },
  streakPopupSub: {
    fontFamily: FONTS.body,
    color: 'rgba(255,255,255,0.7)',
    textAlign: 'center',
  },
});

const bentoStyles = StyleSheet.create({
  tile: {
    borderRadius: s(20),
    padding: s(14),
    borderWidth: 1,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
  },
  tileIconBox: {
    width: s(34),
    height: s(34),
    borderRadius: s(10),
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: vs(8),
  },
  tileLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: fs(9),
    letterSpacing: 1.2,
    marginBottom: vs(1),
  },
  tileValue: {
    fontFamily: FONTS.heading,
    flexWrap: 'wrap',
  },
  tileSub: {
    fontFamily: FONTS.body,
    fontSize: fs(10),
    marginTop: vs(2),
  },
});


