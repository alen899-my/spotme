import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image,
  Animated,
  Dimensions,
  TextInput,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import axios from 'axios';
import { FONTS } from '../../constants/theme';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { API_URL } from '../../utils/api';
import { getToken } from '../../utils/tokenStorage';
import ExercisePreviewModal from '../../components/modals/ExercisePreviewModal';
import OptimizedImage from '../../components/ui/OptimizedImage';
import { CATEGORY_IMAGES, EQUIPMENT_IMAGES } from '../../components/home/RecommendationCard';

const { width: SCREEN_W } = Dimensions.get('window');
const coachAvatarSource = require('../../assets/coach/fit-cartoon-character-training.png');

const DAYS_OPTIONS = [
  { value: 3, label: '3 Days / Week', sub: 'Balanced & high recovery' },
  { value: 4, label: '4 Days / Week', sub: 'Upper / Lower split' },
  { value: 5, label: '5 Days / Week', sub: 'PPL + Upper/Lower' },
  { value: 6, label: '6 Days / Week', sub: 'High volume hypertrophy' },
];

const SPLIT_STYLES = [
  {
    key: 'AI Choice',
    label: 'Recommended Split',
    desc: 'Tailored to your goal, schedule, and recovery',
  },
  {
    key: 'Push / Pull / Legs',
    label: 'Push / Pull / Legs',
    desc: 'Chest, Shoulders & Tris • Back & Bis • Legs',
  },
  {
    key: 'Upper / Lower',
    label: 'Upper / Lower',
    desc: 'Balanced frequency and strength progression',
  },
  {
    key: 'Arnold Split',
    label: 'Arnold Split',
    desc: 'Chest & Back • Shoulders & Arms • Legs',
  },
  {
    key: 'Full Body',
    label: 'Full Body',
    desc: 'Total body training on every session',
  },
  {
    key: 'Bro Split',
    label: 'Bodypart Split',
    desc: 'One primary muscle group per day',
  },
];

const DURATION_OPTIONS = [
  { value: '45 mins', label: '45 min', sub: 'Short & focused' },
  { value: '60 mins', label: '60 min', sub: 'Standard' },
  { value: '75 mins', label: '75 min', sub: 'High volume' },
  { value: '90 mins', label: '90 min', sub: 'Extended' },
];

const SUGGESTED_CHIPS = [
  'Winter Arc Bulk',
  'Arms & Upper Chest Focus',
  'Joint Friendly / No Deadlifts',
  'Athletic Power',
];

interface ReplaceItem {
  session_idx: number;
  exercise_idx: number;
  name: string;
  target: string;
  session_name: string;
}

export default function AISplitBuilderScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();

  // User Profile
  const [userProfile, setUserProfile] = useState<any>(null);
  const [profileLoading, setProfileLoading] = useState(true);

  // Form State
  const [daysPerWeek, setDaysPerWeek] = useState(4);
  const [splitStyle, setSplitStyle] = useState('AI Choice');
  const [sessionDuration, setSessionDuration] = useState('60 mins');
  const [customNotes, setCustomNotes] = useState('');

  // Generation & Result State
  const [generating, setGenerating] = useState(false);
  const [generatingLabel, setGeneratingLabel] = useState('Building Your Split');
  const [progressStep, setProgressStep] = useState(0);
  const [generatedSplit, setGeneratedSplit] = useState<any>(null);
  const [selectedDayIdx, setSelectedDayIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  // Refinement / Replacement State
  const [replaceList, setReplaceList] = useState<ReplaceItem[]>([]);
  const [refineNotes, setRefineNotes] = useState('');
  const [refining, setRefining] = useState(false);

  // Exercise Preview Modal State
  const [previewExercise, setPreviewExercise] = useState<any>(null);

  // Pulse animation for generation
  const pulseAnim = useRef(new Animated.Value(1)).current;

  // Load user profile on mount
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = await getToken();
        const res = await axios.get(`${API_URL}/profile`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        setUserProfile(res.data);
      } catch (err) {
        console.error('Failed to load profile:', err);
      } finally {
        setProfileLoading(false);
      }
    };
    fetchProfile();
  }, []);

  // Animate during generation
  useEffect(() => {
    if (generating) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.12, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        ])
      ).start();

      const timer1 = setTimeout(() => setProgressStep(1), 2000);
      const timer2 = setTimeout(() => setProgressStep(2), 4500);
      const timer3 = setTimeout(() => setProgressStep(3), 7500);

      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
        clearTimeout(timer3);
      };
    }
  }, [generating, pulseAnim]);

  // Initial Split Generation
  const handleGenerate = async () => {
    setGenerating(true);
    setGeneratingLabel('Building Your Split');
    setProgressStep(0);
    setGeneratedSplit(null);
    setReplaceList([]);
    setRefineNotes('');

    try {
      const token = await getToken();
      const res = await axios.post(
        `${API_URL}/workouts/splits/ai-generate`,
        {
          days_per_week: daysPerWeek,
          split_style: splitStyle,
          session_duration: sessionDuration,
          custom_notes: customNotes,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 120000,
        }
      );

      setGeneratedSplit(res.data);
      setSelectedDayIdx(0);
    } catch (err: any) {
      console.error('Split generation error:', err);
      showToast(err.response?.data?.error || 'Failed to generate workout split. Please try again.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  // Toggle Exercise for Replacement
  const toggleReplaceExercise = (sessionIdx: number, exerciseIdx: number, exercise: any) => {
    const sessionName = generatedSplit?.sessions?.[sessionIdx]?.name || `Day ${sessionIdx + 1}`;
    setReplaceList((prev) => {
      const existing = prev.find((item) => item.session_idx === sessionIdx && item.exercise_idx === exerciseIdx);
      if (existing) {
        return prev.filter((item) => !(item.session_idx === sessionIdx && item.exercise_idx === exerciseIdx));
      } else {
        return [
          ...prev,
          {
            session_idx: sessionIdx,
            exercise_idx: exerciseIdx,
            name: exercise.name,
            target: exercise.target,
            session_name: sessionName,
          },
        ];
      }
    });
  };

  const isExerciseMarkedForReplace = (sessionIdx: number, exerciseIdx: number) => {
    return replaceList.some((item) => item.session_idx === sessionIdx && item.exercise_idx === exerciseIdx);
  };

  // Retry with Changes / Refinement
  const handleRetryWithChanges = async () => {
    if (!generatedSplit) return;
    if (replaceList.length === 0 && !refineNotes.trim()) {
      showToast('Check an exercise to replace or enter your adjustment note.', 'info');
      return;
    }

    setRefining(true);
    setGenerating(true);
    setGeneratingLabel('Updating Exercises');
    setProgressStep(0);

    try {
      const token = await getToken();
      const res = await axios.post(
        `${API_URL}/workouts/splits/ai-refine`,
        {
          current_split: generatedSplit,
          replace_exercises: replaceList,
          refine_notes: refineNotes,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
          timeout: 120000,
        }
      );

      setGeneratedSplit(res.data);
      setReplaceList([]);
      setRefineNotes('');
      showToast('Split updated', 'success');
    } catch (err: any) {
      console.error('Refine split error:', err);
      showToast(err.response?.data?.error || 'Failed to refine workout split. Please try again.', 'error');
    } finally {
      setRefining(false);
      setGenerating(false);
    }
  };

  // Transactionally Save Split
  const handleSaveSplit = async () => {
    if (!generatedSplit) return;
    setSaving(true);

    try {
      const token = await getToken();
      const res = await axios.post(
        `${API_URL}/workouts/splits/save-ai-split`,
        generatedSplit,
        {
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      showToast('Program saved', 'success');
      router.replace(`/splits/${res.data.id}` as any);
    } catch (err: any) {
      console.error('Save split error:', err);
      showToast(err.response?.data?.error || 'Failed to save workout split.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const cardBg = isDark ? '#11161B' : '#FFFFFF';
  const cardBorder = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';

  const userGoal = userProfile?.fitness_goal || 'Build Muscle';
  const userLevel = userProfile?.experience_level || 'Intermediate';
  const userName = userProfile?.full_name?.split(' ')[0] || userProfile?.username || 'Lifter';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        {/* ── TOP HEADER ── */}
        <View style={[styles.header, { borderBottomColor: cardBorder, backgroundColor: colors.card }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[styles.backBtn, { borderColor: cardBorder, backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)' }]}
            activeOpacity={0.75}
          >
            <Ionicons name="close" size={20} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.headerCenter}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Split Builder</Text>
            <Text style={[styles.headerSub, { color: colors.textMuted }]}>
              Personalized training program
            </Text>
          </View>

          <View style={{ width: 36 }} />
        </View>

        {/* ── CONTENT BODY ── */}
        {generating ? (
          /* ── GENERATING ANIMATION ── */
          <View style={styles.centerContainer}>
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <View style={[styles.avatarGlow, { borderColor: colors.primary, backgroundColor: cardBg }]}>
                <Image source={coachAvatarSource} style={styles.avatarImg} />
              </View>
            </Animated.View>

            <Text style={[styles.genTitle, { color: colors.text }]}>{generatingLabel}</Text>
            <Text style={[styles.genSub, { color: colors.textMuted }]}>
              Structuring volume, selecting library exercises, and tuning rest periods
            </Text>

            {/* Progress Steps */}
            <View style={styles.stepsWrap}>
              {[
                'Reviewing your goal and recovery profile',
                'Structuring weekly training days',
                'Selecting exercises from library',
                'Setting sets, reps, and rest times',
              ].map((stepText, idx) => {
                const isDone = progressStep > idx;
                const isCurrent = progressStep === idx;
                return (
                  <View key={idx} style={styles.stepRow}>
                    <View
                      style={[
                        styles.stepDot,
                        {
                          backgroundColor: isDone ? '#10B981' : isCurrent ? colors.primary : (isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'),
                        },
                      ]}
                    >
                      {isDone ? (
                        <Ionicons name="checkmark" size={12} color="#FFF" />
                      ) : isCurrent ? (
                        <ActivityIndicator size="small" color="#FFF" />
                      ) : null}
                    </View>
                    <Text
                      style={[
                        styles.stepLabel,
                        {
                          color: isCurrent ? colors.text : isDone ? colors.textMuted : colors.textDim,
                          fontFamily: isCurrent ? FONTS.bodyBold : FONTS.body,
                        },
                      ]}
                    >
                      {stepText}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        ) : generatedSplit ? (
          /* ── SPLIT PREVIEW WITH RETRY & REPLACEMENT ── */
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[styles.previewScroll, { paddingBottom: insets.bottom + 80 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Program Overview Banner */}
            <View style={[styles.programCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <View style={[styles.badgePill, { backgroundColor: colors.primary + '18' }]}>
                  <Ionicons name="flame" size={12} color={colors.primary} />
                  <Text style={[styles.badgePillText, { color: colors.primary }]}>{generatedSplit.template_goal}</Text>
                </View>
                <View style={[styles.badgePill, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }]}>
                  <Text style={[styles.badgePillText, { color: colors.textMuted }]}>{generatedSplit.template_level}</Text>
                </View>
                <View style={[styles.badgePill, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }]}>
                  <Text style={[styles.badgePillText, { color: colors.textMuted }]}>{generatedSplit.template_days}</Text>
                </View>
              </View>

              <Text style={[styles.programName, { color: colors.text }]}>{generatedSplit.name}</Text>
              <Text style={[styles.programDesc, { color: colors.textMuted }]}>{generatedSplit.description}</Text>
            </View>

            {/* Day Navigation Tabs */}
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>PROGRAM SESSIONS</Text>
              <View style={[styles.sectionLine, { backgroundColor: cardBorder }]} />
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dayTabsList}
            >
              {generatedSplit.sessions.map((sess: any, idx: number) => {
                const isSelected = selectedDayIdx === idx;
                return (
                  <TouchableOpacity
                    key={idx}
                    activeOpacity={0.8}
                    onPress={() => setSelectedDayIdx(idx)}
                    style={[
                      styles.dayTab,
                      {
                        backgroundColor: isSelected ? colors.primary : cardBg,
                        borderColor: isSelected ? colors.primary : cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.dayTabNum, { color: isSelected ? '#FFF' : colors.primary }]}>
                      Day {idx + 1}
                    </Text>
                    <Text
                      style={[styles.dayTabTitle, { color: isSelected ? '#FFF' : colors.text }]}
                      numberOfLines={1}
                    >
                      {sess.name.replace(/^Day\s*\d+\s*[-:]?\s*/i, '')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Selected Session Details & Exercises */}
            {generatedSplit.sessions[selectedDayIdx] && (
              <View style={{ marginTop: 14 }}>
                <View style={[styles.sessionHeaderBox, { backgroundColor: cardBg, borderColor: cardBorder }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.sessionHeaderName, { color: colors.text }]}>
                      {generatedSplit.sessions[selectedDayIdx].name}
                    </Text>
                    <Text style={[styles.replaceHintText, { color: colors.textMuted }]}>
                      Tap exercise to preview • Check to replace
                    </Text>
                  </View>
                  {generatedSplit.sessions[selectedDayIdx].target_muscles ? (
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 }}>
                      <MaterialCommunityIcons name="target" size={14} color={colors.primary} />
                      <Text style={[styles.targetMusclesText, { color: colors.primary }]}>
                        {generatedSplit.sessions[selectedDayIdx].target_muscles}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Exercises List */}
                <View style={{ gap: 12, marginTop: 12 }}>
                  {generatedSplit.sessions[selectedDayIdx].exercises.map((ex: any, exIdx: number) => {
                    const isMarked = isExerciseMarkedForReplace(selectedDayIdx, exIdx);
                    const catKey = ex.category ? String(ex.category).trim().toLowerCase() : '';
                    const equipKey = ex.equipment ? String(ex.equipment).trim().toLowerCase() : '';
                    const categoryImg = ex.category_image_url || CATEGORY_IMAGES[catKey] || null;
                    const equipImg = ex.equipment_image_url || EQUIPMENT_IMAGES[equipKey] || null;
                    const thumbUri = ex.gif_url || ex.image_url;

                    return (
                      <TouchableOpacity
                        key={exIdx}
                        activeOpacity={0.84}
                        onPress={() => setPreviewExercise(ex)}
                        style={[
                          styles.exerciseCard,
                          {
                            backgroundColor: isMarked ? (isDark ? 'rgba(239,68,68,0.10)' : 'rgba(239,68,68,0.05)') : cardBg,
                            borderColor: isMarked ? '#EF4444' : cardBorder,
                          },
                        ]}
                      >
                        {/* Left Thumbnail matching Exercises to Try */}
                        <View
                          style={[
                            styles.exThumbWrap,
                            {
                              backgroundColor: isDark ? '#0A0E13' : '#F1F5F9',
                              borderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)',
                            },
                          ]}
                        >
                          {thumbUri ? (
                            <OptimizedImage uri={thumbUri} style={styles.exThumbImg} contentFit="contain" />
                          ) : (
                            <Ionicons name="barbell-outline" size={28} color={colors.textDim} />
                          )}
                        </View>

                        {/* Right Details */}
                        <View style={styles.exInfoCol}>
                          <View style={styles.exTopRow}>
                            <View style={styles.exPillsWrap}>
                              {ex.target ? (
                                <View style={[styles.exTag, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' }]}>
                                  {categoryImg ? (
                                    <OptimizedImage uri={categoryImg} style={styles.exPillThumb} />
                                  ) : null}
                                  <Text style={[styles.exTagText, { color: colors.text }]} numberOfLines={1}>
                                    {ex.target}
                                  </Text>
                                </View>
                              ) : null}
                              {ex.equipment ? (
                                <View style={[styles.exTag, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC' }]}>
                                  {equipImg ? (
                                    <OptimizedImage uri={equipImg} style={styles.exPillThumb} />
                                  ) : null}
                                  <Text style={[styles.exTagText, { color: colors.textMuted }]} numberOfLines={1}>
                                    {ex.equipment}
                                  </Text>
                                </View>
                              ) : null}
                            </View>

                            <TouchableOpacity
                              activeOpacity={0.7}
                              onPress={() => toggleReplaceExercise(selectedDayIdx, exIdx, ex)}
                              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                              style={styles.replaceCheckboxWrap}
                            >
                              <Ionicons
                                name={isMarked ? 'checkbox' : 'square-outline'}
                                size={22}
                                color={isMarked ? '#EF4444' : colors.textDim}
                              />
                            </TouchableOpacity>
                          </View>

                          <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={2}>
                            {ex.name}
                          </Text>

                          <View style={styles.exBottomRow}>
                            <View style={[styles.exStatChip, { backgroundColor: colors.primary + '16' }]}>
                              <Text style={[styles.exStatText, { color: colors.primary }]}>
                                {ex.sets} × {ex.reps}
                              </Text>
                            </View>
                            {ex.rest_time ? (
                              <View style={[styles.exStatChip, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)' }]}>
                                <Text style={[styles.exStatText, { color: colors.textMuted }]}>
                                  {ex.rest_time} rest
                                </Text>
                              </View>
                            ) : null}
                            {isMarked && (
                              <View style={[styles.exStatChip, { backgroundColor: 'rgba(239,68,68,0.14)' }]}>
                                <Text style={[styles.exStatText, { color: '#EF4444' }]}>Replace</Text>
                              </View>
                            )}
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* ── RETRY WITH CHANGES CARD ── */}
            <View style={[styles.retryCard, { backgroundColor: cardBg, borderColor: replaceList.length > 0 ? colors.primary : cardBorder }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={[styles.retryIconBox, { backgroundColor: colors.primary + '18' }]}>
                  <Ionicons name="sync-outline" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.retryCardTitle, { color: colors.text }]}>
                    Adjust Exercises
                  </Text>
                  <Text style={[styles.retryCardSub, { color: colors.textMuted }]}>
                    {replaceList.length > 0
                      ? `${replaceList.length} exercise(s) marked for replacement`
                      : 'Check exercises above to swap or add notes below'}
                  </Text>
                </View>
              </View>

              <TextInput
                style={[
                  styles.refineInput,
                  {
                    color: colors.text,
                    backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                    borderColor: cardBorder,
                  },
                ]}
                placeholder="e.g. Replace marked with dumbbells, add more tricep work, lighter Day 2..."
                placeholderTextColor={colors.textDim}
                value={refineNotes}
                onChangeText={setRefineNotes}
                multiline
                numberOfLines={2}
              />

              <TouchableOpacity
                activeOpacity={0.82}
                onPress={handleRetryWithChanges}
                disabled={refining}
                style={[styles.retryBtn, { backgroundColor: colors.primary }]}
              >
                {refining ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Ionicons name="refresh" size={17} color="#FFF" />
                    <Text style={styles.retryBtnText}>
                      {replaceList.length > 0 ? `Replace Selected (${replaceList.length}) & Retry` : 'Retry with Changes'}
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>

            {/* ── ACTIONS (SAVE OR GO BACK) ── */}
            <View style={styles.previewActions}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleSaveSplit}
                disabled={saving}
                style={[styles.primaryBtn, { backgroundColor: '#10B981' }]}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <>
                    <Ionicons name="checkmark-circle" size={18} color="#FFF" />
                    <Text style={styles.primaryBtnText}>Save Program</Text>
                  </>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setGeneratedSplit(null)}
                disabled={saving}
                style={[styles.secondaryBtn, { borderColor: cardBorder, backgroundColor: cardBg }]}
              >
                <Ionicons name="arrow-back" size={16} color={colors.text} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Go Back</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : (
          /* ── QUESTIONNAIRE FORM (COMPLETE PROFILE AESTHETIC) ── */
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[styles.formScroll, { paddingBottom: insets.bottom + 80 }]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* User Profile Sync Card */}
            <View style={[styles.profileSyncCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={[styles.profileSyncName, { color: colors.text }]}>{userName}</Text>
                  <View style={[styles.syncBadge, { backgroundColor: isDark ? 'rgba(16,185,129,0.14)' : '#E6F0E8' }]}>
                    <Text style={[styles.syncBadgeText, { color: '#10B981' }]}>Profile Synced</Text>
                  </View>
                </View>
                <Text style={[styles.profileSyncDetail, { color: colors.textMuted }]}>
                  Goal: <Text style={{ fontFamily: FONTS.bodyBold, color: colors.text }}>{userGoal}</Text> • Level: {userLevel}
                </Text>
              </View>
            </View>

            {/* Section 1: Training Frequency */}
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>TRAINING FREQUENCY</Text>
              <View style={[styles.sectionLine, { backgroundColor: cardBorder }]} />
            </View>

            <View style={styles.daysGrid}>
              {DAYS_OPTIONS.map((opt) => {
                const isSelected = daysPerWeek === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    activeOpacity={0.82}
                    onPress={() => setDaysPerWeek(opt.value)}
                    style={[
                      styles.dayCard,
                      {
                        borderColor: isSelected ? colors.primary : cardBorder,
                        backgroundColor: isSelected ? (isDark ? 'rgba(37,150,190,0.12)' : 'rgba(37,150,190,0.06)') : cardBg,
                      },
                    ]}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <Text style={[styles.dayCardLabel, { color: isSelected ? colors.primary : colors.text }]}>
                        {opt.label}
                      </Text>
                      {isSelected && <Ionicons name="checkmark-circle" size={18} color={colors.primary} />}
                    </View>
                    <Text style={[styles.dayCardSub, { color: colors.textMuted }]}>{opt.sub}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Section 2: Split Style */}
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>SPLIT STYLE</Text>
              <View style={[styles.sectionLine, { backgroundColor: cardBorder }]} />
            </View>

            <View style={{ gap: 10 }}>
              {SPLIT_STYLES.map((style) => {
                const isSelected = splitStyle === style.key;
                return (
                  <TouchableOpacity
                    key={style.key}
                    activeOpacity={0.82}
                    onPress={() => setSplitStyle(style.key)}
                    style={[
                      styles.styleCard,
                      {
                        borderColor: isSelected ? colors.primary : cardBorder,
                        backgroundColor: isSelected ? (isDark ? 'rgba(37,150,190,0.12)' : 'rgba(37,150,190,0.06)') : cardBg,
                      },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.styleCardLabel, { color: isSelected ? colors.text : colors.text }]}>
                        {style.label}
                      </Text>
                      <Text style={[styles.styleCardDesc, { color: colors.textMuted }]}>{style.desc}</Text>
                    </View>
                    {isSelected ? (
                      <View style={[styles.styleCheckBadge, { backgroundColor: colors.primary }]}>
                        <Ionicons name="checkmark" size={14} color="#FFF" />
                      </View>
                    ) : (
                      <Ionicons name="ellipse-outline" size={20} color={colors.textDim} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Section 3: Duration */}
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>SESSION DURATION</Text>
              <View style={[styles.sectionLine, { backgroundColor: cardBorder }]} />
            </View>

            <View style={styles.durationRow}>
              {DURATION_OPTIONS.map((dur) => {
                const isSelected = sessionDuration === dur.value;
                return (
                  <TouchableOpacity
                    key={dur.value}
                    activeOpacity={0.8}
                    onPress={() => setSessionDuration(dur.value)}
                    style={[
                      styles.durationCard,
                      {
                        backgroundColor: isSelected ? colors.primary : cardBg,
                        borderColor: isSelected ? colors.primary : cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.durationCardText, { color: isSelected ? '#FFF' : colors.text }]}>
                      {dur.label}
                    </Text>
                    <Text style={[styles.durationCardSub, { color: isSelected ? 'rgba(255,255,255,0.85)' : colors.textDim }]}>
                      {dur.sub}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Section 4: Special Focus or Theme Note (e.g. Winter Arc) */}
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>SPECIAL FOCUS OR THEME (OPTIONAL)</Text>
              <View style={[styles.sectionLine, { backgroundColor: cardBorder }]} />
            </View>

            <View style={[styles.noteContainer, { backgroundColor: cardBg, borderColor: cardBorder }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Ionicons name="chatbox-ellipses-outline" size={16} color={colors.primary} />
                <Text style={[styles.noteHeaderLabel, { color: colors.text }]}>
                  Custom Requirements or Focus Areas
                </Text>
              </View>

              <TextInput
                style={[
                  styles.noteTextInput,
                  {
                    color: colors.text,
                    backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)',
                    borderColor: cardBorder,
                  },
                ]}
                placeholder="e.g. Winter arc bulk, prioritize arms & upper chest, bad lower back so avoid barbell deadlifts..."
                placeholderTextColor={colors.textDim}
                value={customNotes}
                onChangeText={setCustomNotes}
                multiline
                numberOfLines={3}
              />

              {/* Quick Suggestion Chips */}
              <View style={styles.chipRow}>
                {SUGGESTED_CHIPS.map((chipText, chipIdx) => (
                  <TouchableOpacity
                    key={chipIdx}
                    activeOpacity={0.75}
                    onPress={() => {
                      setCustomNotes((prev) => (prev ? `${prev}, ${chipText}` : chipText));
                    }}
                    style={[
                      styles.suggestionChip,
                      {
                        backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
                        borderColor: cardBorder,
                      },
                    ]}
                  >
                    <Text style={[styles.suggestionChipText, { color: colors.textMuted }]}>{chipText}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Submit Button */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleGenerate}
              style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop: 8 }]}
            >
              <Text style={styles.primaryBtnText}>Build Split</Text>
            </TouchableOpacity>
          </ScrollView>
        )}
      </KeyboardAvoidingView>

      {/* Exercise Preview Modal */}
      <ExercisePreviewModal
        visible={!!previewExercise}
        exercise={previewExercise}
        onClose={() => setPreviewExercise(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center', alignItems: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { fontFamily: FONTS.bodyBold, fontSize: 16 },
  headerSub: { fontFamily: FONTS.body, fontSize: 11, marginTop: 1 },

  // Section Dividers
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    marginBottom: 4,
  },
  sectionTitle: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11.5,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  sectionLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },

  // Profile Sync Card
  profileSyncCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    gap: 12,
  },
  profileSyncAvatar: {
    width: 44, height: 44, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
  },
  profileSyncName: { fontFamily: FONTS.bodyBold, fontSize: 14.5 },
  profileSyncDetail: { fontFamily: FONTS.body, fontSize: 12.5 },
  profileSyncNote: { fontFamily: FONTS.bodySemiBold, fontSize: 11, marginTop: 2 },

  // Form Scroll
  formScroll: { paddingHorizontal: 16, paddingTop: 14, gap: 14 },

  // Days Grid
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  dayCard: {
    width: (SCREEN_W - 42) / 2,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    position: 'relative',
    gap: 4,
  },
  dayIconWrap: {
    width: 42, height: 42, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 4,
  },
  dayCardLabel: { fontFamily: FONTS.bodyBold, fontSize: 14 },
  dayCardSub: { fontFamily: FONTS.body, fontSize: 11, lineHeight: 15 },
  selectedCheckBadge: {
    position: 'absolute',
    top: 12,
    right: 12,
  },

  // Split Styles
  styleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 15,
    gap: 14,
  },
  styleIconWrap: {
    width: 46, height: 46, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
  },
  styleCardLabel: { fontFamily: FONTS.bodyBold, fontSize: 14.5, marginBottom: 2 },
  styleCardDesc: { fontFamily: FONTS.body, fontSize: 11.5, lineHeight: 16 },
  styleCheckBadge: {
    width: 24, height: 24, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
  },

  // Duration Row
  durationRow: { flexDirection: 'row', gap: 8 },
  durationCard: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  durationCardText: { fontFamily: FONTS.bodyBold, fontSize: 13 },
  durationCardSub: { fontFamily: FONTS.body, fontSize: 9.5 },

  // Custom Note Input
  noteContainer: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
    gap: 8,
  },
  noteHeaderLabel: { fontFamily: FONTS.bodyBold, fontSize: 13 },
  noteTextInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    minHeight: 65,
    textAlignVertical: 'top',
    fontFamily: FONTS.body,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  suggestionChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  suggestionChipText: { fontFamily: FONTS.body, fontSize: 11 },

  // Primary Button
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryBtnText: { fontFamily: FONTS.bodyBold, fontSize: 15, color: '#FFF' },

  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  secondaryBtnText: { fontFamily: FONTS.bodyBold, fontSize: 14 },

  // Generating State
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  avatarGlow: {
    width: 88, height: 88, borderRadius: 44,
    borderWidth: 3,
    padding: 3,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: 20,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 8,
  },
  avatarImg: { width: 76, height: 76, borderRadius: 38 },
  genTitle: { fontFamily: FONTS.bodyBold, fontSize: 18, textAlign: 'center', marginBottom: 4 },
  genSub: { fontFamily: FONTS.body, fontSize: 12.5, textAlign: 'center', marginBottom: 28, maxWidth: 300 },
  stepsWrap: { width: '100%', gap: 14, maxWidth: 340 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepDot: { width: 22, height: 22, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
  stepLabel: { fontSize: 13, flex: 1, lineHeight: 18 },

  // Preview Styles
  previewScroll: { paddingHorizontal: 16, paddingTop: 16 },
  programCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    gap: 10,
    marginBottom: 16,
  },
  badgePill: { paddingHorizontal: 8, paddingVertical: 3.5, borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4 },
  badgePillText: { fontFamily: FONTS.bodyBold, fontSize: 10.5 },
  programName: { fontFamily: FONTS.bodyBold, fontSize: 18.5 },
  programDesc: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 19 },

  dayTabsList: { gap: 8, paddingBottom: 6 },
  dayTab: {
    width: 124,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 11,
    gap: 2,
  },
  dayTabNum: { fontFamily: FONTS.bodyBold, fontSize: 11 },
  dayTabTitle: { fontFamily: FONTS.bodyBold, fontSize: 12.5 },

  sessionHeaderBox: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 14,
  },
  sessionHeaderName: { fontFamily: FONTS.bodyBold, fontSize: 15 },
  replaceHintText: { fontFamily: FONTS.body, fontSize: 11 },
  targetMusclesText: { fontFamily: FONTS.bodyBold, fontSize: 11.5 },

  syncBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  syncBadgeText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 10.5,
  },
  exerciseCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    padding: 12,
    gap: 12,
  },
  exThumbWrap: {
    width: 92,
    height: 100,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  exThumbImg: { width: '100%', height: '100%' },
  exInfoCol: {
    flex: 1,
    minWidth: 0,
    minHeight: 100,
    justifyContent: 'space-between',
    gap: 6,
  },
  exTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
  },
  exPillsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    flex: 1,
    minWidth: 0,
  },
  exPillThumb: {
    width: 14,
    height: 14,
    borderRadius: 3,
  },
  exerciseName: { fontFamily: FONTS.heading, fontSize: 15, lineHeight: 19 },
  exTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    maxWidth: 125,
  },
  exTagText: { fontFamily: FONTS.bodyBold, fontSize: 10 },
  exBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  exStatChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  exStatText: { fontFamily: FONTS.bodyBold, fontSize: 10.5 },
  replaceCheckboxWrap: { paddingLeft: 4 },

  // Retry Card
  retryCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    gap: 12,
    marginTop: 20,
  },
  retryIconBox: {
    width: 34, height: 34, borderRadius: 10,
    justifyContent: 'center', alignItems: 'center',
  },
  retryCardTitle: { fontFamily: FONTS.bodyBold, fontSize: 14.5 },
  retryCardSub: { fontFamily: FONTS.body, fontSize: 11.5, marginTop: 1 },
  refineInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    fontSize: 13,
    minHeight: 55,
    textAlignVertical: 'top',
    fontFamily: FONTS.body,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  retryBtnText: { fontFamily: FONTS.bodyBold, fontSize: 14, color: '#FFF' },

  previewActions: { marginTop: 20, gap: 10 },
});
