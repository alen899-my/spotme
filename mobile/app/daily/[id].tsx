import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, ActivityIndicator, Image, Modal,
  ScrollView, TextInput, Platform, Vibration, Keyboard,
  useWindowDimensions, Animated, AppState,
} from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

import { LinearGradient } from 'expo-linear-gradient';
import axios from 'axios';
import { FONTS } from '../../constants/theme';
import { P } from '../../constants/homeTheme';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { useWorkoutTimer } from '../../contexts/WorkoutTimerContext';
import ActionModal from '../../components/ui/ActionModal';
import RatingModal from '../../components/ui/RatingModal';
import ExercisePreviewModal from '../../components/modals/ExercisePreviewModal';
import ExerciseFilterModal, { ExerciseFilters } from '../../components/exercises/ExerciseFilterModal';
import ExerciseBrowser from '../../components/exercises/ExerciseBrowser';
import { ActiveWorkoutSkeleton } from '../../components/ui/Skeleton';
import * as ImagePicker from 'expo-image-picker';
import OptimizedImage from '../../components/ui/OptimizedImage';
import { optimizeImage } from '../../utils/imageOptimizer';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_URL } from '../../utils/api';
import { getToken } from '../../utils/tokenStorage';
import * as Notifications from 'expo-notifications';
import { useUnits } from '../../contexts/UnitContext';
import { formatWeight, formatWeightValue, formatRecordValue, weightUnit, formatHeight, heightUnit, formatBodyWeight } from '../../utils/units';
import SetLoggerModal from '../../components/workout/SetLoggerModal';
import SwipeableRow from '../../components/ui/SwipeableRow';


function formatTime(sec: number) {
  const m = Math.floor(sec / 60).toString().padStart(2, '0');
  const s = (sec % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

// ─────────────────────────────────────────────────────────────────────────────
// ExerciseCard
// ─────────────────────────────────────────────────────────────────────────────
const ExerciseCard = React.memo(({
  item, colors, workoutStatus, activeExerciseId,
  setTimer, setTimerRunning,
  openGuide, removeExercise, removeSet,
  handleSkipExercise, openSetModal, openEditSet,
  onOpenRating,
  loadingSkip, loadingLogSet,
}: {
  item: any; colors: any; workoutStatus: string;
  activeExerciseId: number | null; setTimer: number; setTimerRunning: boolean;
  openGuide: (item: any) => void; removeExercise: (id: number) => void;
  removeSet: (id: number) => void; handleSkipExercise: (id: number) => void;
  openSetModal: (item: any) => void; openEditSet: (set: any, exercise: any) => void;
  onOpenRating: (id: number) => void;
  loadingSkip: boolean; loadingLogSet: boolean;
}) => {
  const { isDark } = useTheme();
  const { unitSystem } = useUnits();
  const { width: screenWidth } = useWindowDimensions();
  const isSmallMobile = screenWidth < 380;

  const [localRating, setLocalRating] = useState<number | null>(item.rating || null);
  const [expanded, setExpanded] = useState(!item.is_completed && !item.is_skipped);

  useEffect(() => { setLocalRating(item.rating || null); }, [item.rating]);

  // Auto-open when this exercise becomes active
  useEffect(() => {
    if (activeExerciseId === item.id) setExpanded(true);
  }, [activeExerciseId]);

  const completedSets = item.sets?.length || 0;
  const targetSets = item.target_sets || 3;
  const isDone = item.is_completed;
  const isSkipped = item.is_skipped;

  const isActive = activeExerciseId === item.id;
  const isPending = !isDone && !isSkipped && !isActive && completedSets === 0;

  const cardPadding = isSmallMobile ? 12 : 16;
  const imageSize = isSmallMobile ? 66 : 74;

  return (
    <SwipeableRow
      onDelete={() => removeExercise(item.id)}
      deleteLabel="DELETE"
      iconName="trash-outline"
      iconSize={isSmallMobile ? 18 : 20}
      revealedWidth={isSmallMobile ? 74 : 80}
      borderRadius={22}
      style={[
        styles.exCardWrapper,
        isDark ? styles.cardFloatingDark : styles.cardFloatingLight,
        isActive && (isDark ? styles.cardActiveFloatingDark : styles.cardActiveFloatingLight),
      ]}
      disabled={workoutStatus === 'completed'}
    >
      <View style={[
        styles.exCard,
        { 
          backgroundColor: isDark ? (isActive ? '#18181D' : '#131317') : '#FFFFFF', 
          borderWidth: 0,
          padding: cardPadding,
        },
        isSkipped && { opacity: 0.65 },
      ]}>
        {/* ── HEADER (always visible) ── */}
        <TouchableOpacity
          style={styles.exHeader}
          onPress={() => setExpanded(v => !v)}
          activeOpacity={0.85}
        >
          {/* Top meta row: Category pill with image + Equipment + Status pill + Chevron */}
          <View style={styles.topMetaRow}>
            <View style={styles.catEquipWrap}>
              {item.category ? (
                <View style={[
                  styles.catPill,
                  { 
                    backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9',
                    paddingHorizontal: isSmallMobile ? 7 : 9,
                  }
                ]}>
                  {item.category_image_url ? (
                    <OptimizedImage
                      uri={item.category_image_url}
                      style={[styles.catPillThumb, { width: isSmallMobile ? 14 : 16, height: isSmallMobile ? 14 : 16 }]}
                    />
                  ) : (
                    <Ionicons name="fitness-outline" size={12} color={isDark ? colors.primary : P.cta} />
                  )}
                  <Text
                    style={[
                      styles.catPillText,
                      { color: isDark ? '#FFFFFF' : '#1E293B', fontSize: isSmallMobile ? 9 : 10 }
                    ]}
                    numberOfLines={1}
                  >
                    {item.category.toUpperCase()}
                  </Text>
                </View>
              ) : null}

              {item.equipment ? (
                <View style={[
                  styles.equipPill,
                  { 
                    backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC',
                    maxWidth: isSmallMobile ? 105 : 130,
                    paddingHorizontal: isSmallMobile ? 6 : 8,
                  }
                ]}>
                  {item.equipment_image_url ? (
                    <OptimizedImage
                      uri={item.equipment_image_url}
                      style={[styles.equipPillThumb, { width: isSmallMobile ? 13 : 14, height: isSmallMobile ? 13 : 14 }]}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.equipPillText,
                      { color: isDark ? colors.textMuted : '#64748B', fontSize: isSmallMobile ? 9 : 10 }
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {item.equipment}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.topRightActions}>
              {isDone && !isSkipped && (
                <View style={[styles.statusPill, { backgroundColor: '#10B981', paddingHorizontal: isSmallMobile ? 6 : 8 }]}>
                  <Ionicons name="checkmark-circle" size={11} color="#FFF" />
                  <Text style={[styles.statusPillText, { fontSize: isSmallMobile ? 8.5 : 9 }]}>DONE</Text>
                </View>
              )}
              {isActive && !isDone && !isSkipped && (
                <View style={[styles.statusPill, { backgroundColor: P.cta, paddingHorizontal: isSmallMobile ? 6 : 8 }]}>
                  <Ionicons name="flash" size={11} color="#FFF" />
                  <Text style={[styles.statusPillText, { fontSize: isSmallMobile ? 8.5 : 9 }]}>ACTIVE</Text>
                </View>
              )}
              {isPending && !isActive && !isSkipped && (
                <View style={[styles.statusPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0', paddingHorizontal: isSmallMobile ? 6 : 8 }]}>
                  <Ionicons name="hourglass-outline" size={11} color={isDark ? colors.textMuted : '#64748B'} />
                  <Text style={[styles.statusPillText, { color: isDark ? colors.textMuted : '#64748B', fontSize: isSmallMobile ? 8.5 : 9 }]}>PENDING</Text>
                </View>
              )}
              {isSkipped && (
                <View style={[styles.statusPill, { backgroundColor: isDark ? '#334155' : '#CBD5E1', paddingHorizontal: isSmallMobile ? 6 : 8 }]}>
                  <Text style={[styles.statusPillText, { color: isDark ? '#94A3B8' : '#475569', fontSize: isSmallMobile ? 8.5 : 9 }]}>SKIPPED</Text>
                </View>
              )}

              <View style={[
                styles.chevronWrap,
                { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' }
              ]}>
                <Ionicons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={14}
                  color={isDark ? '#FFFFFF' : '#64748B'}
                />
              </View>
            </View>
          </View>

          {/* Main content row: Exercise Image + Name & Progress */}
          <View style={[styles.mainContentRow, { gap: isSmallMobile ? 10 : 14 }]}>
            {/* Exercise thumbnail / GIF with guide hint */}
            <TouchableOpacity
              onPress={(e) => { e.stopPropagation(); openGuide(item); }}
              activeOpacity={0.8}
              style={[
                styles.exImageWrap,
                {
                  width: imageSize,
                  height: imageSize,
                }
              ]}
            >
              <OptimizedImage uri={item.gif_url || item.image_url} style={styles.exImage} />
              <View style={styles.guidePlayHint}>
                <Ionicons name="play" size={10} color="#FFF" />
              </View>
            </TouchableOpacity>

            <View style={styles.exTitleCol}>
              {/* Exercise Name with ellipsis if large */}
              <Text
                style={[
                  styles.exName,
                  { 
                    color: isDark ? '#FFFFFF' : '#0F172A',
                    fontSize: isSmallMobile ? 15 : 16,
                  }
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {item.name}
              </Text>

              {/* Target info */}
              <Text
                style={[
                  styles.targetSubText,
                  { 
                    color: isDark ? colors.textMuted : '#64748B',
                    fontSize: isSmallMobile ? 10.5 : 11.5,
                  }
                ]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                Target: {targetSets} sets • {item.target_reps || '10-12'} reps
              </Text>

              {/* Progress bar / set summary */}
              {item.category?.toLowerCase() === 'cardio' ? (
                <View style={styles.headerProgressWrap}>
                  <Ionicons name="time-outline" size={13} color={isDark ? colors.textMuted : '#64748B'} />
                  <Text
                    style={[
                      styles.headerProgressLabel,
                      { color: isDark ? colors.textMuted : '#64748B', fontSize: isSmallMobile ? 10 : 11 }
                    ]}
                    numberOfLines={1}
                  >
                    {formatTime(item.sets?.reduce((acc: number, s: any) => acc + (s.duration_seconds || 0), 0) || 0)} logged
                  </Text>
                </View>
              ) : (
                <View style={styles.headerProgressWrap}>
                  <View style={[styles.headerProgressBar, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0' }]}>
                    <View style={[
                      styles.headerProgressFill,
                      {
                        width: `${Math.min((completedSets / targetSets) * 100, 100)}%` as any,
                        backgroundColor: isDone ? '#10B981' : (isActive ? P.cta : (isDark ? colors.primary : '#3B82F6')),
                      },
                    ]} />
                  </View>
                  <Text
                    style={[
                      styles.headerProgressLabel,
                      { color: isDark ? colors.textMuted : '#64748B', fontSize: isSmallMobile ? 10 : 11 }
                    ]}
                    numberOfLines={1}
                  >
                    {completedSets}/{targetSets} sets
                  </Text>
                </View>
              )}
            </View>
          </View>
        </TouchableOpacity>

        {/* ── ACCORDION BODY ── */}
        {expanded && (
          <View style={styles.accordionBody}>
            {/* Sets Header */}
            {item.sets && item.sets.length > 0 && (
              <>
                {(() => {
                  const isCardio = item.category?.toLowerCase() === 'cardio';
                  const isBodyweight = item.equipment?.toLowerCase() === 'body weight';
                  const activeSets = item.sets.filter((x: any) => !x.is_skipped);
                  const maxWeight = (isCardio || isBodyweight) ? 0 : Math.max(...activeSets.map((x: any) => Number(x.weight) || 0));
                  const getBadgeColor = (set: any) => {
                    if (isCardio || isBodyweight || maxWeight === 0) return isDark ? colors.primary : P.cta;
                    return isDark ? colors.primary : P.cta;
                  };

                  return (
                    <>
                      <View style={[styles.tableHeader, { justifyContent: 'space-between', alignItems: 'center', borderBottomColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' }]}>
                        <Text style={[styles.tableHeaderText, { color: isDark ? 'rgba(255,255,255,0.5)' : '#64748B' }]}>SETS</Text>
                        {workoutStatus === 'active' && (
                          <TouchableOpacity
                            onPress={() => openSetModal(item)}
                            style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                          >
                            <Ionicons name="add-circle" size={14} color={isDark ? colors.primary : P.cta} />
                            <Text style={[styles.tableHeaderText, { color: isDark ? colors.primary : P.cta }]}>ADD SET</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      {/* Clean Set Rows without SwipeableRow */}
                      {item.sets.map((s: any) => (
                        s.is_skipped ? (
                          <View
                            key={s.id}
                            style={[
                              styles.setCard,
                              {
                                backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F8FAFC',
                                borderColor: isDark ? 'rgba(255,255,255,0.06)' : '#E2E8F0',
                              }
                            ]}
                          >
                            <View style={styles.setCardBody}>
                              <View style={[styles.setCardBadge, { backgroundColor: 'rgba(239,68,68,0.15)' }]}>
                                <Text style={[styles.setCardBadgeText, { color: '#EF4444' }]}>{s.set_number}</Text>
                              </View>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                                <Ionicons name="close" size={14} color="rgba(239,68,68,0.6)" />
                                <Text style={[styles.setCardSkippedLabel, { color: 'rgba(239,68,68,0.6)' }]}>Skipped</Text>
                              </View>
                              {workoutStatus === 'active' && (
                                <TouchableOpacity
                                  onPress={() => removeSet(s.id)}
                                  style={[styles.setCardEdit, { backgroundColor: isDark ? 'rgba(239,68,68,0.15)' : '#FEE2E2' }]}
                                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                >
                                  <Ionicons name="trash-outline" size={14} color="#EF4444" />
                                </TouchableOpacity>
                              )}
                            </View>
                          </View>
                        ) : (
                          <View
                            key={s.id}
                            style={[
                              styles.setCard,
                              {
                                backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F8FAFC',
                                borderColor: isDark ? 'rgba(255,255,255,0.06)' : '#E2E8F0',
                              }
                            ]}
                          >
                            <View style={styles.setCardBody}>
                              <View style={[styles.setCardBadge, { backgroundColor: getBadgeColor(s) }]}>
                                <Text style={styles.setCardBadgeText}>{s.set_number}</Text>
                              </View>
                              <View style={styles.setCardInfo}>
                                <Text style={[styles.setCardMainStat, { color: isDark ? '#FFF' : '#0F172A' }]}>
                                  {isCardio
                                    ? formatTime(s.duration_seconds || 0)
                                    : isBodyweight
                                      ? `${s.reps} reps`
                                      : `${formatWeightValue(Number(s.weight), unitSystem)} ${weightUnit(unitSystem)} × ${s.reps} reps`
                                  }
                                </Text>
                                {!isCardio && (
                                  <Text style={[styles.setCardSubStat, { color: isDark ? 'rgba(255,255,255,0.5)' : '#64748B' }]}>
                                    {formatTime(s.duration_seconds || 0)}
                                  </Text>
                                )}
                              </View>
                              {workoutStatus === 'active' && !isSkipped && (
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                  <TouchableOpacity
                                    onPress={() => openEditSet(s, item)}
                                    style={[styles.setCardEdit, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : '#E2E8F0' }]}
                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                  >
                                    <Ionicons name="pencil" size={14} color={isDark ? '#FFF' : '#334155'} />
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    onPress={() => removeSet(s.id)}
                                    style={[styles.setCardEdit, { backgroundColor: isDark ? 'rgba(239,68,68,0.15)' : '#FEE2E2' }]}
                                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                  >
                                    <Ionicons name="trash-outline" size={14} color="#EF4444" />
                                  </TouchableOpacity>
                                </View>
                              )}
                            </View>
                          </View>
                        )
                      ))}
                    </>
                  );
                })()}
              </>
            )}

            {/* Rating pill — opens modal */}
            {isDone && !isSkipped && (
              <TouchableOpacity
                style={[
                  styles.ratingPill,
                  {
                    backgroundColor: isDark ? colors.inputBg : '#FEF3C7',
                    paddingHorizontal: isSmallMobile ? 12 : 16,
                  }
                ]}
                onPress={() => onOpenRating(item.id)}
                activeOpacity={0.8}
              >
                <Ionicons name="star" size={14} color={P.sun} />
                <Text
                  style={[
                    styles.ratingPillTitle,
                    { color: P.sun, fontSize: isSmallMobile ? 11 : 12 }
                  ]}
                  numberOfLines={1}
                >
                  RATE THIS EXERCISE
                </Text>
                {localRating ? (
                  <View style={[styles.ratingPillBadge, { backgroundColor: P.sun }]}>
                    <Text style={[styles.ratingPillBadgeText, { color: isDark ? '#000' : '#FFF' }]}>{localRating}/10</Text>
                  </View>
                ) : null}
                <Ionicons name="chevron-forward" size={14} color={isDark ? colors.textMuted : '#92610A'} />
              </TouchableOpacity>
            )}

            {/* Footer */}
            <View style={styles.exFooter}>
              {!isSkipped && workoutStatus === 'active' && (completedSets < targetSets || !isDone) && (
                <View style={styles.footerButtonsRow}>
                  <TouchableOpacity
                    style={[
                      styles.skipBtn,
                      {
                        backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F8FAFC',
                        opacity: loadingSkip ? 0.5 : 1,
                        paddingHorizontal: isSmallMobile ? 10 : 13,
                      }
                    ]}
                    onPress={() => handleSkipExercise(item.id)}
                    disabled={loadingSkip}
                  >
                    <Ionicons name="play-skip-forward-outline" size={13} color={isDark ? colors.textMuted : '#64748B'} />
                    <Text
                      style={[
                        styles.skipBtnText,
                        { color: isDark ? colors.textMuted : '#64748B', fontSize: isSmallMobile ? 10.5 : 11 }
                      ]}
                    >
                      {loadingSkip ? '...' : 'SKIP'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.logSetBtn, { opacity: loadingLogSet ? 0.8 : 1 }]}
                    onPress={() => openSetModal(item)}
                    disabled={loadingLogSet}
                  >
                    <LinearGradient
                      colors={isActive ? [P.sun, P.sunDeep] : [P.cta, P.ctaDark]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={[styles.logSetBtnGrad, { paddingHorizontal: isSmallMobile ? 10 : 14 }]}
                    >
                      {loadingLogSet ? <ActivityIndicator size="small" color={isActive ? '#000' : '#FFF'} /> : (
                        <>
                          <Ionicons
                            name={activeExerciseId === item.id && setTimer > 0 ? 'play' : 'add-circle'}
                            size={15}
                            color={isActive ? '#000' : '#FFF'}
                          />
                          <Text
                            style={[
                              styles.logSetBtnText,
                              { 
                                color: isActive ? '#000' : '#FFF',
                                fontSize: isSmallMobile ? 12 : 13,
                              }
                            ]}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                          >
                            {activeExerciseId === item.id && setTimerRunning
                              ? (isSmallMobile ? 'CONTINUE' : 'CONTINUE SET')
                              : `LOG SET ${completedSets + 1}`}
                          </Text>
                        </>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={(e) => { e.stopPropagation(); removeExercise(item.id); }}
                    style={[
                      styles.cardTrashBtn,
                      {
                        backgroundColor: isDark ? 'rgba(239,68,68,0.12)' : '#FEE2E2',
                      }
                    ]}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="trash-outline" size={15} color="#EF4444" />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </View>
        )}
      </View>
    </SwipeableRow>
  );
});

// ─────────────────────────────────────────────────────────────────────────────
// RestShakeIcon — bouncing ring animation when rest hits 0
// ─────────────────────────────────────────────────────────────────────────────
const RestShakeIcon = ({ restTimer, restRunning }: { restTimer: number; restRunning: boolean }) => {
  const bounceAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const prevTimer = useRef(restTimer);
  const [alertTriggered, setAlertTriggered] = useState(false);
  const loopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (restTimer === 0 && prevTimer.current > 0) {
      setAlertTriggered(true);
      const bounce = Animated.loop(
        Animated.sequence([
          Animated.timing(bounceAnim, { toValue: 1.25, duration: 200, useNativeDriver: true }),
          Animated.timing(bounceAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
        ])
      );
      const rotate = Animated.loop(
        Animated.sequence([
          Animated.timing(rotateAnim, { toValue: 1, duration: 150, useNativeDriver: true }),
          Animated.timing(rotateAnim, { toValue: -1, duration: 150, useNativeDriver: true }),
          Animated.timing(rotateAnim, { toValue: 0, duration: 150, useNativeDriver: true }),
        ])
      );
      loopRef.current = Animated.parallel([bounce, rotate]);
      loopRef.current.start();
    } else if (restTimer > 0) {
      setAlertTriggered(false);
      if (loopRef.current) {
        loopRef.current.stop();
        loopRef.current = null;
      }
      bounceAnim.setValue(1);
      rotateAnim.setValue(0);
    }
    prevTimer.current = restTimer;
    return () => {
      if (loopRef.current) {
        loopRef.current.stop();
        loopRef.current = null;
      }
    };
  }, [restTimer]);

  const isAlert = alertTriggered;
  const { colors, isDark } = useTheme();
  const rotateInterpolation = rotateAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-15deg', '0deg', '15deg'],
  });
  return (
    <Animated.View style={{ transform: [{ scale: bounceAnim }, { rotate: rotateInterpolation }] }}>
      <View style={[styles.dashIconBox, { backgroundColor: isAlert ? '#EF4444' : (isDark ? colors.inputBg : P.ctaDark) }]}>
        <Ionicons name={isAlert ? 'alert-circle' : 'cafe'} size={16} color={isDark ? colors.primary : '#FFF'} />
      </View>
    </Animated.View>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Main Screen
// ─────────────────────────────────────────────────────────────────────────────
export default function ActiveWorkoutScreen() {
  const router = useRouter();
  const { id: workoutId, editing } = useLocalSearchParams();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { showToast } = useToast();
  const { unitSystem } = useUnits();
  const { width: SCREEN_WIDTH } = useWindowDimensions();

  const [workout, setWorkout] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const handleRateExercise = async (dailyExId: number, rating: number) => {
    try {
      const token = await getToken();
      setWorkout((prev: any) => {
        if (!prev || !prev.exercises) return prev;
        return {
          ...prev,
          exercises: prev.exercises.map((ex: any) =>
            ex.id === dailyExId ? { ...ex, rating } : ex
          ),
        };
      });
      await axios.patch(`${API_URL}/daily/exercises/${dailyExId}/rating`, { rating }, {
        headers: { Authorization: `Bearer ${token}` },
      });
      showToast('Rating saved! 🌟');
    } catch (err) {
      console.error('Error saving exercise rating:', err);
      showToast('Failed to save rating', 'error');
    }
  };

  const handleOpenRating = (id: number) => setRatingExerciseId(id);

  const {
    workoutElapsed,
    restTimer,
    restRunning,
    isWorkoutActive,
    startWorkoutSession,
    endWorkoutSession,
    startRestTimer,
    stopRestTimer,
    pauseIdleTimer,
    resumeIdleTimer,
    setWorkoutElapsed,
    setRestTimer,
  } = useWorkoutTimer();

  const [activeExercise, setActiveExercise] = useState<any>(null);
  const [derivedActiveId, setDerivedActiveId] = useState<number | null>(null);
  const [activeSetNum, setActiveSetNum] = useState(1);
  const [setModalVisible, setSetModalVisible] = useState(false);
  const setModalSlideAnim = useRef(new Animated.Value(0)).current;
  const setModalFadeAnim = useRef(new Animated.Value(0)).current;
  const [setModalClosing, setSetModalClosing] = useState(false);

  const openModal = useCallback(() => {
    setSetModalClosing(false);
    setSetModalVisible(true);
    Animated.parallel([
      Animated.spring(setModalSlideAnim, {
        toValue: 1, useNativeDriver: true, tension: 90, friction: 11,
      }),
      Animated.timing(setModalFadeAnim, {
        toValue: 1, duration: 160, useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const closeModal = useCallback(() => {
    setSetModalClosing(true);
    Animated.parallel([
      Animated.timing(setModalSlideAnim, {
        toValue: 0, duration: 180, useNativeDriver: true,
      }),
      Animated.timing(setModalFadeAnim, {
        toValue: 0, duration: 150, useNativeDriver: true,
      }),
    ]).start(() => {
      setSetModalVisible(false);
      setEditingSet(null);
      setSetModalClosing(false);
    });
  }, []);

  const [setTimer, setSetTimer] = useState(0);
  const [setTimerRunning, setSetTimerRunning] = useState(false);
  const setTimerRef = useRef<any>(null);

  const setTimerStartedAtRef = useRef<number>(Date.now());

  const [inputWeight, setInputWeight] = useState('');
  const [inputReps, setInputReps] = useState('');

  const [showFinishModal, setShowFinishModal] = useState(false);
  const [showEditMetricsModal, setShowEditMetricsModal] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [updatingMetrics, setUpdatingMetrics] = useState(false);
  const [loadingLogSet, setLoadingLogSet] = useState(false);
  const [loadingSkip, setLoadingSkip] = useState(false);
  const [loadingAddEx, setLoadingAddEx] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [timerModalVisible, setTimerModalVisible] = useState(false);
  const [selectedTimerType, setSelectedTimerType] = useState<'workout' | 'rest' | null>(null);
  const [editingTimer, setEditingTimer] = useState(false);
  const [editTimerInput, setEditTimerInput] = useState('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [showDeleteSetModal, setShowDeleteSetModal] = useState(false);
  const [deleteSetId, setDeleteSetId] = useState<number | null>(null);
  const [editingSet, setEditingSet] = useState<any>(null);
  const [loadingEditSet, setLoadingEditSet] = useState(false);
  const [ratingExerciseId, setRatingExerciseId] = useState<number | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    if (workout?.status === 'completed' && editing !== 'true') {
      router.replace(`/daily/view/${workoutId}`);
    }
  }, [workout?.status, editing]);

  const restTimerPrevRef = useRef(restTimer);
  useEffect(() => {
    if (restTimer === 0 && restTimerPrevRef.current > 0) {
      showToast("Time's up! Get ready for next set 🔔");
    }
    restTimerPrevRef.current = restTimer;
  }, [restTimer]);

  // Track keyboard height so modal padding adjusts dynamically
  useEffect(() => {
    const show = Keyboard.addListener('keyboardWillShow', e => setKeyboardHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener('keyboardWillHide', () => setKeyboardHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);

  const [guideModalVisible, setGuideModalVisible] = useState(false);
  const [guideExercise, setGuideExercise] = useState<any>(null);

  const [addExModalVisible, setAddExModalVisible] = useState(false);
  const [browseCategory, setBrowseCategory] = useState<string | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [exercisesInCategory, setExercisesInCategory] = useState<any[]>([]);
  const [loadingExs, setLoadingExs] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const LIMIT = 20;
  const [filterVisible, setFilterVisible] = useState(false);
  const [exerciseFilters, setExerciseFilters] = useState<ExerciseFilters>({
    categories: [], bodyParts: [], equipment: [], targets: [], minRating: 0,
  });

  const [finishWeight, setFinishWeight] = useState('');
  const [uploadingPhotos, setUploadingPhotos] = useState<string[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerUri, setViewerUri] = useState<string | null>(null);

  const fetchWorkout = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await axios.get(`${API_URL}/daily/workouts/${workoutId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setWorkout(res.data);
      if (res.data.status === 'active') {
        startWorkoutSession(
          workoutId as string,
          res.data.total_duration_seconds || 0,
          res.data.total_rest_seconds || 0,
        );
      }
    } catch (err) {
      console.error('Error fetching workout:', err);
    } finally {
      setLoading(false);
    }
  }, [workoutId, startWorkoutSession]);

  useFocusEffect(useCallback(() => { fetchWorkout(); }, [fetchWorkout]));

  // Derive active exercise from workout data when no explicit active exercise is set
  useEffect(() => {
    if (!workout?.exercises || activeExercise) return;
    const withProgress = workout.exercises.find(
      (ex: any) => !ex.is_completed && !ex.is_skipped && (ex.sets?.length || 0) > 0
    );
    if (withProgress) { setDerivedActiveId(withProgress.id); return; }
    const firstIncomplete = workout.exercises.find(
      (ex: any) => !ex.is_completed && !ex.is_skipped
    );
    setDerivedActiveId(firstIncomplete?.id || null);
  }, [workout, activeExercise]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && setTimerRunning) {
        setSetTimer(Math.floor((Date.now() - setTimerStartedAtRef.current) / 1000));
      }
    });
    return () => subscription.remove();
  }, [setTimerRunning]);

  const toggleSetTimer = async () => {
    if (setTimerRunning) {
      clearInterval(setTimerRef.current);
      setSetTimerRunning(false);
    } else {
      stopRestTimer();
      setTimerStartedAtRef.current = Date.now() - (setTimer * 1000);
      setTimerRef.current = setInterval(() => {
        setSetTimer(Math.floor((Date.now() - setTimerStartedAtRef.current) / 1000));
      }, 1000);
      setSetTimerRunning(true);
    }
  };

  const startRest = async (seconds: number) => {
    await startRestTimer(seconds);
  };

  const openSetModal = (ex: any) => {
    if (activeExercise?.id !== ex.id && !setTimerRunning) {
      setSetTimer(0);
      setInputWeight('');
      setInputReps('');
    }
    setActiveExercise(ex);
    setEditingSet(null);
    setActiveSetNum((ex.sets?.length || 0) + 1);
    pauseIdleTimer();
    openModal();
  };

  const openEditSet = (set: any, exercise: any) => {
    if (setTimerRef.current) { clearInterval(setTimerRef.current); setSetTimerRunning(false); }
    setActiveExercise(exercise);
    setEditingSet(set);
    setInputWeight(String(set.weight || ''));
    setInputReps(String(set.reps || ''));
    setSetTimer(set.duration_seconds || 0);
    openModal();
  };

  const handleLogSet = async () => {
    if (loadingLogSet) return;
    const isCardio = activeExercise?.category?.toLowerCase() === 'cardio';
    const isBodyweight = activeExercise?.equipment?.toLowerCase() === 'body weight';
    if (!isCardio && (!inputReps || parseInt(inputReps) === 0)) {
      showToast('Enter reps completed', 'info');
      return;
    }
    setLoadingLogSet(true);
    if (setTimerRunning) { clearInterval(setTimerRef.current); setSetTimerRunning(false); }
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/daily/exercises/${activeExercise.id}/sets`, {
        set_number: isCardio ? 1 : activeSetNum,
        weight: isCardio || isBodyweight ? 0 : (parseFloat(inputWeight) || 0),
        reps: isCardio ? 1 : parseInt(inputReps),
        duration_seconds: isCardio ? setTimer : setTimer,
        rest_seconds: 0,
        workout_duration: workoutElapsed,
      }, { headers: { Authorization: `Bearer ${token}` } });
      showToast(isCardio ? `Duration logged! 🔥` : `Set ${activeSetNum} logged! 🔥`);
      closeModal();
      setSetTimer(0);
      setSetTimerRunning(false);
      fetchWorkout();
      
      // Check if all exercises are completed or skipped after this set is logged
      let allCompleted = false;
      if (workout?.exercises) {
        const isCurrentExerciseCompleting = (activeExercise.sets?.length || 0) + 1 >= (activeExercise.target_sets || 3);
        allCompleted = workout.exercises.every((ex: any) => {
          if (ex.id === activeExercise.id) {
            return isCurrentExerciseCompleting;
          }
          return ex.is_completed || ex.is_skipped;
        });
      }

      if (!isCardio && !allCompleted) {
        const restMatch = (activeExercise.target_rest_time || '60s').match(/\d+/);
        const restSec = restMatch ? parseInt(restMatch[0]) : 60;
        startRest(restSec);
      }
    } catch (err) {
      console.error('Error logging set:', err);
      showToast('Failed to log set', 'error');
    } finally {
      setLoadingLogSet(false);
      resumeIdleTimer();
    }
  };

  const handleEditSet = async () => {
    if (loadingEditSet || !editingSet) return;
    setLoadingEditSet(true);
    try {
      const token = await getToken();
      const payload: any = {
        weight: parseFloat(inputWeight) || 0,
        reps: parseInt(inputReps) || 0,
        duration_seconds: setTimer,
      };
      await axios.patch(`${API_URL}/daily/sets/${editingSet.id}`, payload, {
        headers: { Authorization: `Bearer ${token}` },
      });
      showToast('Set updated! ✏️');
      closeModal();
      fetchWorkout();
    } catch (err) {
      console.error('Error editing set:', err);
      showToast('Failed to update set', 'error');
    } finally {
      setLoadingEditSet(false);
    }
  };

  const handleSkipSet = async () => {
    if (loadingSkip) return;
    setLoadingSkip(true);
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/daily/exercises/${activeExercise.id}/sets`, {
        set_number: activeSetNum, weight: 0, reps: 0, duration_seconds: 0,
        rest_seconds: 0, workout_duration: workoutElapsed, is_skipped: true,
      }, { headers: { Authorization: `Bearer ${token}` } });
      showToast(`Set ${activeSetNum} skipped`);
      closeModal();
      fetchWorkout();
    } catch (err) {
      console.error('Error skipping set:', err);
      showToast('Failed to skip set', 'error');
    } finally {
      setLoadingSkip(false);
    }
  };

  const handleSkipExercise = async (exerciseId: number) => {
    if (loadingSkip) return;
    setLoadingSkip(true);
    try {
      const token = await getToken();
      await axios.patch(`${API_URL}/daily/exercises/${exerciseId}/skip`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      showToast('Exercise skipped');
      fetchWorkout();
    } catch (err) {
      console.error('Error skipping exercise:', err);
      showToast('Failed to skip exercise', 'error');
    } finally {
      setLoadingSkip(false);
    }
  };

  const openGuide = (exercise: any) => { setGuideExercise(exercise); setGuideModalVisible(true); };

  const openAddExercise = async () => {
    setAddExModalVisible(true);
    setBrowseCategory(null);
    try {
      const token = await getToken();
      const res = await axios.get(`${API_URL}/workouts/exercises/categories`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setCategories(res.data);
    } catch (err) { console.error('Error fetching categories:', err); }
  };

  const selectCategory = async (cat: string) => {
    setBrowseCategory(cat);
    setSearchQuery('');
    setPage(0);
    setHasMore(true);
    setExerciseFilters({ categories: [], bodyParts: [], equipment: [], targets: [], minRating: 0 });
    fetchExtraExercises('', cat, 0);
  };

  const fetchExtraExercises = async (q: string, cat: string | null, p: number = 0) => {
    if (p === 0) setLoadingExs(true); else setLoadingMore(true);
    try {
      const token = await getToken();
      const offset = p * LIMIT;
      const params: any = { q, category: cat, limit: LIMIT, offset };
      if (exerciseFilters.bodyParts.length > 0) params.body_part = exerciseFilters.bodyParts.join(',');
      if (exerciseFilters.equipment.length > 0) params.equipment = exerciseFilters.equipment.join(',');
      if (exerciseFilters.targets.length > 0) params.target = exerciseFilters.targets.join(',');
      if (exerciseFilters.minRating > 0) params.min_rating = exerciseFilters.minRating;
      const res = await axios.get(`${API_URL}/workouts/exercises/search`, {
        params,
        headers: { Authorization: `Bearer ${token}` },
      });
      const newExs = res.data;
      if (p === 0) {
        if (cat) setExercisesInCategory(newExs); else setSearchResults(newExs);
      } else {
        if (cat) setExercisesInCategory(prev => [...prev, ...newExs]);
        else setSearchResults(prev => [...prev, ...newExs]);
      }
      setHasMore(newExs.length === LIMIT);
      setPage(p);
    } catch (err) { console.error('Error fetching extra exercises:', err); }
    finally { setLoadingExs(false); setLoadingMore(false); }
  };

  useEffect(() => {
    if (!addExModalVisible) return;
    const timeout = setTimeout(() => {
      if (searchQuery.length >= 2 || (addExModalVisible && !browseCategory && searchQuery === '')) {
        fetchExtraExercises(searchQuery, browseCategory, 0);
      }
    }, 300);
    return () => clearTimeout(timeout);
  }, [searchQuery, browseCategory, addExModalVisible]);

  const loadMoreExtra = () => {
    if (!loadingExs && !loadingMore && hasMore) fetchExtraExercises(searchQuery, browseCategory, page + 1);
  };

  const addExtraExercise = async (ex: any) => {
    if (loadingAddEx) return;
    setLoadingAddEx(true);
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/daily/workouts/${workoutId}/exercises`, {
        exercise_id: ex.id, target_sets: 3, target_reps: '10-12', target_weight: 0,
      }, { headers: { Authorization: `Bearer ${token}` } });
      showToast(`${ex.name} added to session!`);
      setAddExModalVisible(false);
      fetchWorkout();
    } catch (err) {
      console.error('Error adding extra exercise:', err);
      showToast('Failed to add exercise', 'error');
    } finally { setLoadingAddEx(false); }
  };

  const handleSearch = (text: string) => {
    setSearchQuery(text);
    if (text.length >= 2) setIsSearching(true);
    else if (text.length === 0) setIsSearching(false);
  };

  const handleSaveAndExit = async () => {
    setUpdatingMetrics(true);
    try {
      const token = await getToken();
      await axios.patch(`${API_URL}/daily/workouts/${workoutId}/metrics`, {
        total_duration_seconds: workoutElapsed,
      }, { headers: { Authorization: `Bearer ${token}` } });
      showToast('Workout saved in progress!', 'info');
      setShowExitModal(false);
      router.back();
    } catch (err) {
      console.error('Error saving and exiting:', err);
      showToast('Failed to save workout', 'error');
    } finally { setUpdatingMetrics(false); }
  };

  const removeExercise = (dailyExId: number) => { setDeleteId(dailyExId); setShowDeleteModal(true); };
  const handleConfirmDelete = async () => {
    if (!deleteId) return;
    try {
      const token = await getToken();
      await axios.delete(`${API_URL}/daily/exercises/${deleteId}`, { headers: { Authorization: `Bearer ${token}` } });
      showToast('Exercise removed');
      setShowDeleteModal(false);
      setDeleteId(null);
      fetchWorkout();
    } catch (err) {
      console.error('Error removing exercise:', err);
      showToast('Failed to remove exercise', 'error');
    }
  };

  const removeSet = (setId: number) => { setDeleteSetId(setId); setShowDeleteSetModal(true); };
  const handleConfirmDeleteSet = async () => {
    if (!deleteSetId) return;
    try {
      const token = await getToken();
      await axios.delete(`${API_URL}/daily/sets/${deleteSetId}`, { headers: { Authorization: `Bearer ${token}` } });
      showToast('Set removed');
      setShowDeleteSetModal(false);
      setDeleteSetId(null);
      fetchWorkout();
    } catch (err) {
      console.error('Error removing set:', err);
      showToast('Failed to remove set', 'error');
    }
  };

  const openTimerDetail = (type: 'workout' | 'rest') => {
    setSelectedTimerType(type);
    setTimerModalVisible(true);
  };

  const getTimerModalDetails = () => {
    switch (selectedTimerType) {
      case 'workout':   return { title: 'TOTAL WORKOUT',   value: formatTime(workoutElapsed),   color: P.cta,      icon: 'timer-outline' };
      case 'rest':      return { title: 'CURRENT REST',    value: formatTime(restTimer),         color: P.ctaDark,  icon: 'cafe-outline'  };
      default:          return { title: '', value: '', color: '#000', icon: 'help' };
    }
  };

  const handleSaveChanges = async () => {
    if (!workoutId) { showToast('Workout ID missing', 'error'); return; }
    setFinishing(true);
    try {
      const token = await getToken();
      await axios.patch(`${API_URL}/daily/workouts/${workoutId}/recalculate`, {}, {
        headers: { Authorization: `Bearer ${token}` },
      });
      showToast('Workout updated! ✅');
      router.back();
    } catch (err) {
      console.error('Error recalculating workout:', err);
      showToast('Failed to save changes', 'error');
    } finally {
      setFinishing(false);
    }
  };

  const handleFinishWorkout = async () => {
    if (!workoutId) { showToast('Workout ID missing', 'error'); return; }
    setFinishing(true);
    try {
      const token = await getToken();
      let totalVolume = 0;
      if (workout?.exercises) {
        for (const ex of workout.exercises) {
          if (ex.sets) {
            for (const s of ex.sets) {
              totalVolume += (parseFloat(s.weight) || 0) * (parseInt(s.reps) || 0);
            }
          }
        }
      }
      await axios.patch(`${API_URL}/daily/workouts/${workoutId}/complete`, {
        total_duration_seconds: workoutElapsed,
        total_volume: Math.round(totalVolume),
      }, { headers: { Authorization: `Bearer ${token}` } });
      endWorkoutSession();
      showToast('Workout finished! Great job! 🏆');
      router.replace(`/daily/complete?id=${workoutId}&duration=${workoutElapsed}&volume=${totalVolume}`);
    } catch (err: any) {
      console.error('Error finishing workout:', err);
      showToast('Failed to save workout', 'error');
      setFinishing(false);
    }
  };

  const handleDownload = async (uri: string) => {
    if (Platform.OS === 'web') {
      const link = document.createElement('a');
      link.href = uri;
      link.download = `spotme-workout-${Date.now()}.jpg`;
      link.click();
    } else {
      try {
        const isAvailable = await Sharing.isAvailableAsync();
        if (isAvailable) { await Sharing.shareAsync(uri); }
        else showToast('Sharing not available', 'error');
      } catch (err) { console.error('Download error:', err); showToast('Failed to download photo', 'error'); }
    }
  };

  const handleUpdatePhotos = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.7,
    });
    if (!result.canceled) {
      if (!workoutId) { showToast('Workout ID not found', 'error'); return; }
      const newUris = result.assets.map(a => a.uri);
      setUploadingPhotos(newUris);
      setLoadingPhotos(true);
      try {
        const token = await getToken();
        const formData = new FormData();
        for (const [index, asset] of result.assets.entries()) {
          const uri = await optimizeImage(asset.uri, 'workout');
          if (Platform.OS === 'web') {
            const response = await fetch(uri);
            const blob = await response.blob();
            formData.append('photos', blob, `photo_${Date.now()}_${index}.jpg`);
          } else {
            const name = uri.split('/').pop() || `photo_${index}.jpg`;
            const match = /\.(\w+)$/.exec(name);
            const type = match ? `image/${match[1]}` : 'image/jpeg';
            formData.append('photos', { uri: Platform.OS === 'android' ? uri : uri.replace('file://', ''), name, type } as any);
          }
        }
        await axios.post(`${API_URL}/daily/workouts/${workoutId}/photos`, formData, {
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'multipart/form-data' },
        });
        showToast('Photos uploaded!');
        fetchWorkout();
      } catch (err) {
        console.error('Error uploading photos:', err);
        showToast('Failed to upload photos', 'error');
      } finally { setLoadingPhotos(false); setUploadingPhotos([]); }
    }
  };

  const handleDeletePhoto = async (photoId: number) => {
    try {
      const token = await getToken();
      await axios.delete(`${API_URL}/daily/photos/${photoId}`, { headers: { Authorization: `Bearer ${token}` } });
      showToast('Photo removed');
      fetchWorkout();
    } catch (err) { console.error('Error deleting photo:', err); showToast('Failed to remove photo', 'error'); }
  };

  const handleUpdateMetrics = async () => {
    setUpdatingMetrics(true);
    try {
      const token = await getToken();
      await axios.patch(`${API_URL}/daily/workouts/${workoutId}/metrics`, {
        post_workout_weight: parseFloat(finishWeight) || 0,
      }, { headers: { Authorization: `Bearer ${token}` } });
      showToast('Metrics updated!');
      setShowEditMetricsModal(false);
      fetchWorkout();
    } catch (err) { console.error('Error updating metrics:', err); showToast('Failed to update metrics', 'error'); }
    finally { setUpdatingMetrics(false); }
  };

  const openEditMetrics = () => {
    setFinishWeight(String(workout?.post_workout_weight || ''));
    setShowEditMetricsModal(true);
  };

  const activeExerciseId = activeExercise?.id || derivedActiveId;

  const completedCount = workout?.exercises?.filter((e: any) => e.is_completed).length || 0;
  const totalCount = workout?.exercises?.length || 0;
  const sortedExercises = [...(workout?.exercises || [])].sort((a: any, b: any) => {
    const aActive = activeExerciseId === a.id ? 1 : 0;
    const bActive = activeExerciseId === b.id ? 1 : 0;
    const aDone = a.is_completed ? 1 : 0;
    const bDone = b.is_completed ? 1 : 0;
    const aSkipped = a.is_skipped ? 1 : 0;
    const bSkipped = b.is_skipped ? 1 : 0;
    const aScore = aSkipped ? 4 : aDone ? 3 : aActive ? 0 : 1;
    const bScore = bSkipped ? 4 : bDone ? 3 : bActive ? 0 : 1;
    return aScore - bScore;
  });

  const displayStatus = editing === 'true' ? 'active' : workout?.status;

  const renderExercise = useCallback(({ item }: { item: any }) => (
    <ExerciseCard
      item={item} colors={colors} workoutStatus={displayStatus}
      activeExerciseId={activeExerciseId} setTimer={setTimer} setTimerRunning={setTimerRunning}
      openGuide={openGuide} removeExercise={removeExercise} removeSet={removeSet}
      handleSkipExercise={handleSkipExercise} openSetModal={openSetModal}
      openEditSet={openEditSet}
      onOpenRating={handleOpenRating} loadingSkip={loadingSkip} loadingLogSet={loadingLogSet}
    />
  ), [colors, displayStatus, activeExerciseId, setTimer, setTimerRunning, openGuide,
    removeExercise, removeSet, handleSkipExercise, openSetModal, openEditSet, handleOpenRating, loadingSkip, loadingLogSet]);

  if (loading) return <ActiveWorkoutSkeleton />;

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={styles.container}>
        {/* Header */}
        <View style={[styles.header, { paddingTop: 12 }]}>
          <TouchableOpacity onPress={() => editing === 'true' ? router.back() : (workout?.status === 'completed' ? router.back() : setShowExitModal(true))}>
            <Ionicons name={editing === 'true' || workout?.status === 'completed' ? 'arrow-back' : 'close'} size={28} color={colors.text} />
          </TouchableOpacity>
          {editing === 'true' ? (
            <TouchableOpacity
              style={[styles.finishBtn, { opacity: finishing ? 0.7 : 1, backgroundColor: '#3B82F6' }]}
              onPress={handleSaveChanges}
              disabled={finishing}
            >
              {finishing ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.finishBtnText}>SAVE CHANGES</Text>}
            </TouchableOpacity>
          ) : workout?.status === 'active' ? (
            <TouchableOpacity
              style={[styles.finishBtn, { opacity: finishing ? 0.7 : 1 }]}
              onPress={() => setShowFinishModal(true)}
              disabled={finishing}
            >
              {finishing ? <ActivityIndicator size="small" color="#FFF" /> : <Text style={styles.finishBtnText}>FINISH</Text>}
            </TouchableOpacity>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        {/* ── Dashboard row with ① rest shake icon ── */}
        {workout?.status === 'active' && editing !== 'true' && (
          <View style={[styles.dashboardRow, { backgroundColor: colors.bg }]}>
            <View style={[
              styles.dashboardPill, 
              { 
                backgroundColor: isDark ? colors.card : P.cta, 
                borderColor: isDark ? colors.border : P.ctaDark,
                borderWidth: isDark ? 1 : 1,
                shadowColor: isDark ? 'transparent' : P.ctaDeep,
              }
            ]}>
              <TouchableOpacity style={styles.dashSegment} onPress={() => openTimerDetail('workout')}>
                <View style={[styles.dashIconBox, { backgroundColor: P.sun }]}>
                  <Ionicons name="timer" size={16} color={isDark ? P.ink : "#FFF"} />
                </View>
                <View style={styles.dashTextWrap}>
                  <Text style={[styles.dashLabel, { color: isDark ? colors.textMuted : 'rgba(255,255,255,0.72)' }]}>WORKOUT</Text>
                  <Text style={[styles.dashText, { color: isDark ? colors.text : '#FFF' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{formatTime(workoutElapsed)}</Text>
                </View>
              </TouchableOpacity>

              <View style={[styles.dashDivider, { backgroundColor: isDark ? colors.border : 'rgba(255,255,255,0.16)' }]} />

              {/* ① Shake icon instead of toast */}
              <TouchableOpacity style={styles.dashSegment} onPress={() => openTimerDetail('rest')}>
                <RestShakeIcon restTimer={restTimer} restRunning={restRunning} />
                <View style={styles.dashTextWrap}>
                  <Text style={[styles.dashLabel, { color: isDark ? colors.textMuted : 'rgba(255,255,255,0.72)' }]}>REST</Text>
                  <Text style={[styles.dashText, { color: isDark ? colors.text : '#FFF' }, restTimer === 0 && restRunning ? { color: '#EF4444' } : null]}
                    numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
                    {formatTime(restTimer)}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <FlatList
          data={sortedExercises}
          keyExtractor={item => String(item.id)}
          renderItem={renderExercise}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <Text style={[styles.workoutTitle, { color: colors.text }]}>{workout?.title || workout?.session_name || 'Workout Session'}</Text>
              <View style={styles.progressRow}>
                <Text style={[styles.progressText, { color: colors.textMuted }]}>
                  {completedCount} of {totalCount} exercises completed
                </Text>
                <Text style={[styles.progressPercent, { color: P.cta }]}>
                  {Math.round((completedCount / (totalCount || 1)) * 100)}%
                </Text>
              </View>
              <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
                <View style={[styles.progressFill, { width: `${(completedCount / (totalCount || 1)) * 100}%` as any }]} />
              </View>

              {(workout?.photos?.length > 0 || uploadingPhotos.length > 0) && (
                <View style={{ marginTop: 24, marginBottom: 10 }}>
                  <View style={styles.sectionHeader}>
                    <Ionicons name="camera" size={18} color={P.cta} />
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>SESSION PHOTOS</Text>
                  </View>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingVertical: 10 }}>
                    {workout?.photos?.map((p: any) => (
                      <TouchableOpacity key={p.id} style={styles.photoThumbWrap} onPress={() => { setViewerUri(p.photo_url); setViewerVisible(true); }}>
                        <OptimizedImage uri={p.photo_url} style={styles.photoThumb} />
                        <TouchableOpacity style={styles.removePhotoBtn} onPress={() => handleDeletePhoto(p.id)}>
                          <Ionicons name="close" size={14} color="#FFF" />
                        </TouchableOpacity>
                      </TouchableOpacity>
                    ))}
                    {uploadingPhotos.map((uri, idx) => (
                      <View key={`uploading-${idx}`} style={[styles.photoThumbWrap, { opacity: 0.6 }]}>
                        <OptimizedImage uri={uri} style={styles.photoThumb} />
                        <View style={[StyleSheet.absoluteFill, { justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.3)' }]}>
                          <ActivityIndicator size="small" color="#FFF" />
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>
          }
          ListFooterComponent={workout?.status === 'active' || editing === 'true' ? (
            <View style={styles.footerContainer}>
              <TouchableOpacity style={[styles.addExFooterBtn, { borderColor: colors.border }]} onPress={openAddExercise}>
                <Ionicons name="add-circle-outline" size={20} color={P.cta} />
                <Text style={[styles.addExFooterText, { color: colors.text }]}>ADD EXTRA EXERCISE</Text>
              </TouchableOpacity>
            </View>
          ) : undefined}
        />
      </View>

      {/* Set Logger Modal — redesigned premium cross-platform experience */}
      <SetLoggerModal
        visible={setModalVisible}
        activeExercise={activeExercise}
        activeSetNum={activeSetNum}
        editingSet={editingSet}
        setTimer={setTimer}
        setTimerRunning={setTimerRunning}
        inputWeight={inputWeight}
        inputReps={inputReps}
        loadingLogSet={loadingLogSet}
        loadingEditSet={loadingEditSet}
        loadingSkip={loadingSkip}
        keyboardHeight={keyboardHeight}
        workoutElapsed={workoutElapsed}
        restTimer={restTimer}
        setModalSlideAnim={setModalSlideAnim}
        setModalFadeAnim={setModalFadeAnim}
        onClose={closeModal}
        onToggleTimer={toggleSetTimer}
        onResetTimer={() => {
          setSetTimer(0);
          setTimerStartedAtRef.current = Date.now();
          clearInterval(setTimerRef.current);
          setSetTimerRunning(false);
        }}
        onChangeWeight={setInputWeight}
        onChangeReps={setInputReps}
        onLogSet={handleLogSet}
        onEditSet={handleEditSet}
        onSkipSet={handleSkipSet}
      />

      <ActionModal visible={showFinishModal} type="confirm" title="Finish Session?" message="Are you sure you want to end this workout? All your stats will be finalized." confirmText={finishing ? 'FINISHING...' : 'YES, FINISH'} onConfirm={handleFinishWorkout} onCancel={() => setShowFinishModal(false)} />
      <ActionModal visible={showExitModal} type="confirm" title="Save & Exit?" message="Your workout is in progress. Save current progress and continue later?" confirmText={updatingMetrics ? 'SAVING...' : 'SAVE & EXIT'} onConfirm={handleSaveAndExit} onCancel={() => setShowExitModal(false)} />
      <ActionModal visible={showDeleteModal} type="delete" title="Remove Exercise?" message="Are you sure you want to remove this movement from today's session? This won't affect your main split." confirmText="REMOVE" onConfirm={handleConfirmDelete} onCancel={() => { setShowDeleteModal(false); setDeleteId(null); }} />
      <ActionModal visible={showDeleteSetModal} type="delete" title="Delete Set?" message="Are you sure you want to remove this set? Your volume and stats will be updated." confirmText="DELETE" onConfirm={handleConfirmDeleteSet} onCancel={() => { setShowDeleteSetModal(false); setDeleteSetId(null); }} />

      <ExercisePreviewModal visible={guideModalVisible} exercise={guideExercise} onClose={() => setGuideModalVisible(false)} />

      <RatingModal
        visible={ratingExerciseId !== null}
        onClose={() => setRatingExerciseId(null)}
        currentRating={workout?.exercises?.find((e: any) => e.id === ratingExerciseId)?.rating}
        onRate={async (r) => { await handleRateExercise(ratingExerciseId!, r); }}
        colors={colors}
        isDark={isDark}
        insets={insets}
        title="Rate this Exercise"
        subtitle="How was this exercise?"
      />

      {/* Add Exercise Modal */}
      <Modal visible={addExModalVisible} transparent animationType="none" onRequestClose={() => setAddExModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, height: '85%' }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Add Exercise</Text>
              <TouchableOpacity onPress={() => setAddExModalVisible(false)} style={{ position: 'absolute', top: 0, right: 16 }}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <ExerciseBrowser
              apiEndpoint="/workouts/exercises/search"
              variant="add"
              onSelectExercise={(exercise) => {
                setGuideExercise(exercise);
                setGuideModalVisible(true);
              }}
              onAddExercise={(exercise) => addExtraExercise(exercise)}
              emptyMessage="No exercises found"
            />
          </View>
        </View>
      </Modal>

      {/* Photo Viewer Modal */}
      <Modal visible={viewerVisible} transparent animationType="fade" onRequestClose={() => setViewerVisible(false)}>
        <View style={styles.viewerOverlay}>
          <TouchableOpacity style={styles.viewerClose} onPress={() => setViewerVisible(false)}>
            <Ionicons name="close" size={32} color="#FFF" />
          </TouchableOpacity>
          {viewerUri && (
            <>
              <OptimizedImage uri={viewerUri} style={styles.viewerImage} contentFit="contain" />
              <TouchableOpacity style={styles.downloadBtn} onPress={() => handleDownload(viewerUri)}>
                <LinearGradient colors={['rgba(0,0,0,0.6)', 'rgba(0,0,0,0.8)']} style={styles.downloadBtnGrad}>
                  <Ionicons name="download-outline" size={24} color="#FFF" />
                  <Text style={{ color: '#FFF', fontFamily: FONTS.bodyBold, marginLeft: 10 }}>DOWNLOAD / SHARE</Text>
                </LinearGradient>
              </TouchableOpacity>
            </>
          )}
        </View>
      </Modal>

      {/* Edit Metrics Modal */}
      <Modal visible={showEditMetricsModal} transparent animationType="none" onRequestClose={() => setShowEditMetricsModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card, maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Workout Metrics</Text>
                <Text style={[styles.modalSub, { color: colors.textMuted }]}>Update your session data</Text>
              </View>
              <TouchableOpacity onPress={() => setShowEditMetricsModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <View style={{ flex: 1, minHeight: 300 }}>
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
                <View style={styles.finishSection}>
                  <View style={styles.sectionHeader}>
                    <Ionicons name="scale" size={20} color="#10B981" />
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Body Weight</Text>
                  </View>
                  <TextInput
                    style={[styles.numInput, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.border, textAlign: 'left', paddingHorizontal: 16 }]}
                    placeholder={`Enter weight in ${weightUnit(unitSystem)} (e.g. 75.5)`}
                    placeholderTextColor={colors.textDim}
                    keyboardType="decimal-pad"
                    value={finishWeight}
                    onChangeText={setFinishWeight}
                  />
                </View>
              </ScrollView>
            </View>
            <TouchableOpacity style={[styles.saveSetBtn, { marginTop: 20 }]} onPress={handleUpdateMetrics} disabled={updatingMetrics}>
              <LinearGradient colors={['#10B981', '#059669']} style={styles.saveSetBtnGrad}>
                {updatingMetrics ? <ActivityIndicator color="#FFF" /> : (
                  <>
                    <Ionicons name="checkmark-done" size={22} color="#FFF" />
                    <Text style={styles.saveSetBtnText}>UPDATE METRICS</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Timer Detail Modal */}
      <Modal visible={timerModalVisible} transparent animationType="fade" onRequestClose={() => setTimerModalVisible(false)}>
        <TouchableOpacity style={styles.timerModalOverlay} activeOpacity={1} onPress={() => setTimerModalVisible(false)}>
          {selectedTimerType && (
            <View style={[{ width: SCREEN_WIDTH * 0.8, padding: 30, borderRadius: 32, alignItems: 'center', elevation: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.5, shadowRadius: 15 }, { backgroundColor: getTimerModalDetails().color }]}>
              <Ionicons name={getTimerModalDetails().icon as any} size={48} color="#FFF" />
              <Text style={styles.timerDetailTitle}>{getTimerModalDetails().title}</Text>
              {editingTimer ? (
                <TextInput
                  style={[styles.timerDetailEditInput, { color: '#FFF', borderBottomColor: 'rgba(255,255,255,0.5)' }]}
                  value={editTimerInput}
                  onChangeText={setEditTimerInput}
                  keyboardType="number-pad"
                  autoFocus
                  onBlur={() => setEditingTimer(false)}
                  onSubmitEditing={() => {
                    const parts = editTimerInput.split(':');
                    let totalSec = 0;
                    if (parts.length === 3) {
                      totalSec = parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseInt(parts[2]);
                    } else if (parts.length === 2) {
                      totalSec = parseInt(parts[0]) * 60 + parseInt(parts[1]);
                    } else {
                      totalSec = parseInt(editTimerInput) || 0;
                    }
                    if (selectedTimerType === 'workout') {
                      setWorkoutElapsed(totalSec);
                    } else {
                      setRestTimer(totalSec);
                    }
                    setEditingTimer(false);
                  }}
                  placeholder="MM:SS"
                  placeholderTextColor="rgba(255,255,255,0.4)"
                />
              ) : (
                <TouchableOpacity onPress={() => { setEditTimerInput(getTimerModalDetails().value); setEditingTimer(true); }}>
                  <Text style={styles.timerDetailValue}>{getTimerModalDetails().value}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.timerDetailClose} onPress={() => setTimerModalVisible(false)}>
                <Text style={styles.timerDetailCloseText}>CLOSE</Text>
              </TouchableOpacity>
            </View>
          )}
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}


const styles = StyleSheet.create({
  container:       { flex: 1 },
  header:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12, marginBottom: 8 },
  finishBtn:       { backgroundColor: P.cta, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 12 },
  finishBtnText:   { fontFamily: FONTS.bodyBold, fontSize: 13, color: '#FFF', letterSpacing: 1 },

  // Dashboard
  dashboardRow:    { paddingHorizontal: 16, marginBottom: 20 },
  dashboardPill:   { flexDirection: 'row', alignItems: 'center', borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1, elevation: 4, shadowColor: P.ctaDeep, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.14, shadowRadius: 10, backgroundColor: P.cta, borderColor: P.ctaDark },
  dashSegment:     { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 0 },
  dashIconBox:     { width: 32, height: 32, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  dashTextWrap:    { flex: 1, minWidth: 0 },
  dashLabel:       { fontFamily: FONTS.bodyBold, fontSize: 9, letterSpacing: 0.5, color: 'rgba(255,255,255,0.72)' },
  dashText:        { fontFamily: FONTS.heading, fontSize: 14, letterSpacing: 0.3, color: '#FFF' },
  dashDivider:     { width: 1, height: 24, marginHorizontal: 10, backgroundColor: 'rgba(255,255,255,0.16)' },
  skipRestBtn:     { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },

  // List
  listContent:     { paddingHorizontal: 16, paddingBottom: 40 },
  listHeader:      { marginBottom: 18 },
  workoutTitle:    { fontFamily: FONTS.heading, fontSize: 20, marginBottom: 6 },
  progressRow:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  progressText:    { fontFamily: FONTS.body, fontSize: 13 },
  progressPercent: { fontFamily: FONTS.heading, fontSize: 16 },
  progressBar:     { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill:    { height: '100%', backgroundColor: P.cta, borderRadius: 3 },
  statusPill:      { flexDirection: 'row', alignItems: 'center', gap: 3.5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, flexShrink: 0 },
  statusPillText:  { fontFamily: FONTS.bodyBold, fontSize: 9, color: '#FFF', letterSpacing: 0.5 },

  // Exercise card (3D floating effect, no borders, mobile-first responsive)
  exCardWrapper:          { marginBottom: 16, borderRadius: 22 },
  cardFloatingDark:       { shadowColor: '#000000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.95, shadowRadius: 20, elevation: 12 },
  cardFloatingLight:      { shadowColor: '#0F172A', shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.14, shadowRadius: 22, elevation: 10 },
  cardActiveFloatingDark: { shadowColor: P.cta, shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.7, shadowRadius: 24, elevation: 16 },
  cardActiveFloatingLight:{ shadowColor: P.cta, shadowOffset: { width: 0, height: 14 }, shadowOpacity: 0.4, shadowRadius: 24, elevation: 14 },

  exCard:              { borderRadius: 22, overflow: 'hidden' },
  exHeader:            { flexDirection: 'column', gap: 10 },
  topMetaRow:          { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', width: '100%', gap: 8 },
  catEquipWrap:        { flexDirection: 'row', alignItems: 'center', gap: 6, rowGap: 4, flex: 1, minWidth: 0, flexWrap: 'wrap' },
  topRightActions:     { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0, alignSelf: 'flex-start' },
  catPill:             { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, borderRadius: 8, flexShrink: 0 },
  catPillThumb:        { borderRadius: 4 },
  catPillText:         { fontFamily: FONTS.bodyBold, letterSpacing: 0.5 },
  equipPill:           { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, borderRadius: 8, flexShrink: 1 },
  equipPillThumb:      { borderRadius: 3 },
  equipPillText:       { fontFamily: FONTS.body },

  mainContentRow:      { flexDirection: 'row', alignItems: 'center', width: '100%' },
  exImageWrap:         { borderRadius: 15, overflow: 'hidden', position: 'relative', flexShrink: 0 },
  exImage:             { width: '100%', height: '100%', borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.08)' },
  guidePlayHint:       { position: 'absolute', bottom: 4, right: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', alignItems: 'center' },
  exTitleCol:          { flex: 1, minWidth: 0, justifyContent: 'center' },
  exName:              { fontFamily: FONTS.bodyBold, letterSpacing: 0.1, marginBottom: 2, flexShrink: 1 },
  targetSubText:       { fontFamily: FONTS.body, marginBottom: 5, flexShrink: 1 },
  headerProgressWrap:  { flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%' },
  headerProgressBar:   { flex: 1, height: 5, borderRadius: 3, overflow: 'hidden', minWidth: 35 },
  headerProgressFill:  { height: '100%', borderRadius: 3 },
  headerProgressLabel: { fontFamily: FONTS.bodyBold, flexShrink: 0 },
  chevronWrap:         { width: 26, height: 26, borderRadius: 13, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  accordionBody:       { marginTop: 12, paddingTop: 12 },

  tableHeader:         { flexDirection: 'row', marginBottom: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.1)' },
  tableHeaderText:     { fontFamily: FONTS.bodyBold, fontSize: 10, letterSpacing: 0.5, color: 'rgba(255,255,255,0.5)', textTransform: 'uppercase' },

  // ── Set cards (clean old design, no swipe delete) ──
  setCard:             { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, marginBottom: 10, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  setCardBody:         { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 16, gap: 14 },
  setCardBadge:        { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },
  setCardBadgeText:    { fontFamily: FONTS.bodyBold, fontSize: 13, color: '#FFF' },

  setCardInfo:         { flex: 1 },
  setCardMainStat:     { fontFamily: FONTS.heading, fontSize: 16, color: '#FFF' },
  setCardSubStat:      { fontFamily: FONTS.body, fontSize: 13, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  setCardSkippedLabel: { fontFamily: FONTS.bodyBold, fontSize: 14, color: 'rgba(255,255,255,0.35)', letterSpacing: 0.5 },
  setCardEdit:         { width: 32, height: 32, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center' },

  // Rating pill
  ratingPill:          { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, borderRadius: 14, marginTop: 10, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 5, elevation: 2 },
  ratingPillTitle:     { flex: 1, fontFamily: FONTS.bodyBold, letterSpacing: 0.7 },
  ratingPillBadge:     { borderRadius: 7, paddingHorizontal: 7, paddingVertical: 2, flexShrink: 0 },
  ratingPillBadgeText: { fontFamily: FONTS.bodyBold, fontSize: 10.5 },

  // Footer
  exFooter:            { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  footerButtonsRow:    { flexDirection: 'row', gap: 8, flex: 1, alignItems: 'center', width: '100%' },
  skipLabel:           { fontFamily: FONTS.bodyBold, fontSize: 12, letterSpacing: 1, color: 'rgba(255,255,255,0.72)' },
  skipBtn:             { flexDirection: 'row', alignItems: 'center', gap: 4, height: 44, borderRadius: 12, justifyContent: 'center', flexShrink: 0 },
  skipBtnText:         { fontFamily: FONTS.bodyBold },
  logSetBtn:           { borderRadius: 12, overflow: 'hidden', height: 44, flex: 1, minWidth: 0 },
  logSetBtnGrad:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: '100%' },
  logSetBtnText:       { fontFamily: FONTS.bodyBold, color: '#FFF' },
  cardTrashBtn:        { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center', flexShrink: 0 },

  // Footer add button
  footerContainer:   { gap: 20, marginTop: 10, marginBottom: 40 },
  addExFooterBtn:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 16, borderStyle: 'dashed', borderWidth: 1.5, borderRadius: 18, marginTop: 8, marginBottom: 40 },
  addExFooterText:   { fontFamily: FONTS.bodyBold, fontSize: 13.5, letterSpacing: 0.5 },

  // Photos
  sectionHeader:     { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  sectionTitle:      { fontFamily: FONTS.bodyBold, fontSize: 14, flex: 1 },
  photoThumbWrap:    { width: 120, height: 160, borderRadius: 16, overflow: 'hidden' },
  photoThumb:        { width: '100%', height: '100%' },
  removePhotoBtn:    { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(224,0,0,0.8)', width: 20, height: 20, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },

  // Modals
  modalOverlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  timerModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' },
  modalContent:      { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 0, paddingTop: 24, paddingBottom: Platform.OS === 'ios' ? 40 : 24 },
  modalContentAnimated: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 0, paddingTop: 24, overflow: 'hidden' },
  modalHeader:       { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24, paddingHorizontal: 20 },
  modalCloseBtn:     { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  modalTitle:        { fontFamily: FONTS.heading, fontSize: 20, marginBottom: 2 },
  modalSub:          { fontFamily: FONTS.body, fontSize: 13 },
  exerciseGif:       { width: 56, height: 56, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)' },
  clockWrap:         { alignItems: 'center', marginBottom: 28, paddingHorizontal: 20 },
  clockTime:         { fontFamily: FONTS.heading, fontSize: 56, letterSpacing: 2, marginBottom: 16 },
  clockBtn:          { borderRadius: 40, overflow: 'hidden', marginBottom: 10 },
  clockBtnGrad:      { width: 72, height: 72, justifyContent: 'center', alignItems: 'center' },
  resetText:         { fontFamily: FONTS.body, fontSize: 13 },
  inputRow:          { flexDirection: 'row', gap: 16, marginBottom: 24, paddingHorizontal: 20 },
  inputGroup:        { flex: 1 },
  inputGroupCentered:{ flex: 1 },
  inputLabel:        { fontFamily: FONTS.bodyBold, fontSize: 11, letterSpacing: 1, marginBottom: 8 },
  numInput:          { height: 60, borderRadius: 14, borderWidth: 1, textAlign: 'center', fontFamily: FONTS.heading, fontSize: 26 },
  saveSetBtn:        { flex: 1, borderRadius: 18, overflow: 'hidden' },
  saveSetBtnGrad:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56 },
  saveSetBtnText:    { fontFamily: FONTS.bodyBold, fontSize: 15, color: '#FFF', letterSpacing: 1 },
  modalSkipBtn:      { flex: 0.7, height: 56, borderRadius: 18, borderWidth: 1, justifyContent: 'center', alignItems: 'center' },
  modalSkipBtnText:  { fontFamily: FONTS.bodyBold, fontSize: 13, letterSpacing: 1 },
  setModalActions:   { flexDirection: 'row', gap: 12, marginTop: 4, marginBottom: 16, paddingHorizontal: 20 },

  // Browse
  catGrid:       { gap: 12 },
  catCard:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, borderRadius: 16 },
  catText:       { fontFamily: FONTS.bodyBold, fontSize: 15, textTransform: 'capitalize' },
  browserItem:   { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: 1 },
  browserImg:    { width: 50, height: 50, borderRadius: 10, marginRight: 14, backgroundColor: '#FFF' },
  browserName:   { fontFamily: FONTS.bodyBold, fontSize: 15, marginBottom: 2 },
  browserMeta:   { fontFamily: FONTS.body, fontSize: 12 },
  searchWrap:    { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, height: 54, borderRadius: 16, marginBottom: 20, gap: 10 },
  searchInput:   { flex: 1, fontFamily: FONTS.body, fontSize: 15, padding: 0 },
  avgRatingBadge:{ flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1, marginLeft: 4 },
  avgRatingText: { fontFamily: FONTS.bodyBold, fontSize: 10 },
  addBtnSmall:   { padding: 6, justifyContent: 'center', alignItems: 'center' },

  // Viewer
  viewerOverlay:   { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' },
  viewerClose:     { position: 'absolute', top: 50, right: 20, zIndex: 100 },
  viewerImage:     { width: '100%', height: '80%' },
  downloadBtn:     { position: 'absolute', bottom: 40, borderRadius: 20, overflow: 'hidden' },
  downloadBtnGrad: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 14 },

  // Timer detail
  timerDetailTitle:     { fontFamily: FONTS.bodyBold, fontSize: 14, color: 'rgba(255,255,255,0.8)', marginTop: 20, letterSpacing: 2 },
  timerDetailValue:     { fontFamily: FONTS.heading, fontSize: 48, color: '#FFF', marginVertical: 10 },
  timerDetailEditInput: { fontFamily: FONTS.heading, fontSize: 48, color: '#FFF', marginVertical: 10, borderBottomWidth: 2, textAlign: 'center', minWidth: 200 },
  timerDetailClose:     { marginTop: 20, paddingHorizontal: 30, paddingVertical: 12, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 16 },
  timerDetailCloseText: { fontFamily: FONTS.bodyBold, fontSize: 14, color: '#FFF' },

  // Metrics modal
  finishSection: { marginBottom: 24 },
  addExtraSetBtn: { padding: 4 },
});