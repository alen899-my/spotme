import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Modal,
  TouchableOpacity,
  ActivityIndicator,
  useWindowDimensions,
  StatusBar,
  Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import OptimizedImage from '../../components/ui/OptimizedImage';
import { CATEGORY_IMAGES, EQUIPMENT_IMAGES } from '../../components/home/RecommendationCard';
import axios from 'axios';

import { FONTS } from '../../constants/theme';
import { P } from '../../constants/homeTheme';
import { useTheme } from '../../contexts/ThemeContext';
import { API_URL } from '../../utils/api';
import { getToken } from '../../utils/tokenStorage';

const formatLabel = (value?: string | null) =>
  value
    ? value
        .split(' ')
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ')
    : 'N/A';

export default function ExerciseDetailScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { width } = useWindowDimensions();

  const [exercise, setExercise] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [previewVisible, setPreviewVisible] = useState(false);

  useEffect(() => {
    const fetchDetail = async () => {
      try {
        const token = await getToken();
        const res = await axios.get(`${API_URL}/exercises/${id}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        });
        setExercise(res.data);
      } catch (err) {
        console.error('Failed to fetch exercise detail:', err);
        setError(true);
      } finally {
        setLoading(false);
      }
    };

    fetchDetail();
  }, [id]);

  const shellWidth = Math.min(width - 32, 720);
  const imageUri = exercise?.gif_url || exercise?.image_url || null;
  const steps = Array.isArray(exercise?.instruction_steps_en) ? exercise.instruction_steps_en : [];
  const secondaryMuscles = Array.isArray(exercise?.secondary_muscles) ? exercise.secondary_muscles : [];

  const catKey = exercise?.category ? String(exercise.category).trim().toLowerCase() : '';
  const equipKey = exercise?.equipment ? String(exercise.equipment).trim().toLowerCase() : '';
  const categoryImg = exercise?.category_image_url || CATEGORY_IMAGES[catKey] || null;
  const equipImg = exercise?.equipment_image_url || EQUIPMENT_IMAGES[equipKey] || null;

  if (loading) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (error || !exercise) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg }]}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.textMuted} />
        <Text style={[styles.errorText, { color: colors.text }]}>Exercise not found</Text>
        <TouchableOpacity onPress={() => router.back()} style={[styles.backActionBtn, { backgroundColor: colors.primary }]} activeOpacity={0.88}>
          <Text style={styles.backActionBtnText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.bg }]} edges={['top']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* Clean Top Bar */}
      <View style={[styles.topBar, { borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: isDark ? colors.inputBg : '#F1F5F9', borderColor: colors.border }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.topBarTitle, { color: colors.text }]} numberOfLines={1}>
          Exercise Overview
        </Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 28, 40), alignItems: 'center', paddingTop: 16 }}
      >
        <View style={{ width: shellWidth, gap: 16 }}>
          {/* Media Preview Card */}
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={() => imageUri && setPreviewVisible(true)}
            style={[styles.mediaCard, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: colors.border }]}
          >
            {imageUri ? (
              <OptimizedImage uri={imageUri} style={styles.mediaImage} contentFit="contain" />
            ) : (
              <View style={styles.mediaFallback}>
                <Ionicons name="barbell-outline" size={52} color={colors.textMuted} />
              </View>
            )}
            {imageUri && (
              <View style={[styles.expandBadge, { backgroundColor: isDark ? 'rgba(0,0,0,0.6)' : 'rgba(15,23,42,0.72)' }]}>
                <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
              </View>
            )}
          </TouchableOpacity>

          {/* Title & Pills Card */}
          <View style={[styles.card, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: colors.border }]}>
            <View style={styles.pillsRow}>
              {exercise.category ? (
                <View style={[styles.metaPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F1F5F9' }]}>
                  {categoryImg ? (
                    <OptimizedImage uri={categoryImg} style={styles.pillThumb} />
                  ) : (
                    <Ionicons name="fitness-outline" size={13} color={colors.primary} />
                  )}
                  <Text style={[styles.metaPillText, { color: colors.text }]}>{formatLabel(exercise.category)}</Text>
                </View>
              ) : null}

              {exercise.equipment ? (
                <View style={[styles.metaPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F8FAFC', borderWidth: 1, borderColor: colors.border }]}>
                  {equipImg ? (
                    <OptimizedImage uri={equipImg} style={styles.pillThumb} />
                  ) : (
                    <Ionicons name="barbell-outline" size={13} color={colors.textMuted} />
                  )}
                  <Text style={[styles.metaPillText, { color: colors.textMuted }]}>{formatLabel(exercise.equipment)}</Text>
                </View>
              ) : null}

              {exercise.avg_rating !== undefined && exercise.avg_rating !== null && Number(exercise.avg_rating) > 0 ? (
                <View style={[styles.ratingPill, { backgroundColor: isDark ? 'rgba(247,203,22,0.14)' : '#FEF3C7' }]}>
                  <Ionicons name="star" size={12} color="#F59E0B" />
                  <Text style={styles.ratingText}>{Number(exercise.avg_rating).toFixed(1)}</Text>
                </View>
              ) : null}
            </View>

            <Text style={[styles.exerciseTitle, { color: colors.text }]}>{exercise.name}</Text>

            {/* Target & Equipment Visual Breakdown */}
            <View style={styles.infoGrid}>
              <View style={[styles.infoTile, { backgroundColor: isDark ? colors.inputBg : '#F8FAFC', borderColor: colors.border }]}>
                <Text style={[styles.infoLabel, { color: colors.textMuted }]}>TARGET MUSCLE</Text>
                <Text style={[styles.infoValue, { color: colors.text }]}>{formatLabel(exercise.target)}</Text>
              </View>

              <View style={[styles.infoTile, { backgroundColor: isDark ? colors.inputBg : '#F8FAFC', borderColor: colors.border }]}>
                <Text style={[styles.infoLabel, { color: colors.textMuted }]}>EQUIPMENT</Text>
                <View style={styles.infoValueRow}>
                  {equipImg ? <OptimizedImage uri={equipImg} style={styles.tileThumb} /> : null}
                  <Text style={[styles.infoValue, { color: colors.text, flexShrink: 1 }]}>{formatLabel(exercise.equipment)}</Text>
                </View>
              </View>

              {exercise.body_part ? (
                <View style={[styles.infoTile, { backgroundColor: isDark ? colors.inputBg : '#F8FAFC', borderColor: colors.border }]}>
                  <Text style={[styles.infoLabel, { color: colors.textMuted }]}>BODY PART</Text>
                  <View style={styles.infoValueRow}>
                    {categoryImg ? <OptimizedImage uri={categoryImg} style={styles.tileThumb} /> : null}
                    <Text style={[styles.infoValue, { color: colors.text, flexShrink: 1 }]}>{formatLabel(exercise.body_part)}</Text>
                  </View>
                </View>
              ) : null}

              {secondaryMuscles.length > 0 ? (
                <View style={[styles.infoTile, { backgroundColor: isDark ? colors.inputBg : '#F8FAFC', borderColor: colors.border }]}>
                  <Text style={[styles.infoLabel, { color: colors.textMuted }]}>SECONDARY</Text>
                  <Text style={[styles.infoValue, { color: colors.text }]}>
                    {secondaryMuscles.map((m: string) => formatLabel(m)).join(', ')}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          {/* Instructions Card */}
          <View style={[styles.card, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: colors.border }]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>How to Perform</Text>
              <View style={[styles.stepBadge, { backgroundColor: isDark ? 'rgba(37,150,190,0.16)' : '#E0F2FE' }]}>
                <Text style={[styles.stepCount, { color: colors.primary }]}>{steps.length || 1} steps</Text>
              </View>
            </View>

            {steps.length > 0 ? (
              <View style={styles.stepsList}>
                {steps.map((step: string, index: number) => (
                  <View key={`${step}-${index}`} style={[styles.stepRow, index < steps.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border, paddingBottom: 12 }]}>
                    <View style={[styles.stepNumber, { backgroundColor: isDark ? 'rgba(37,150,190,0.16)' : '#E0F2FE' }]}>
                      <Text style={[styles.stepNumberText, { color: colors.primary }]}>{index + 1}</Text>
                    </View>
                    <Text style={[styles.stepText, { color: colors.textMuted }]}>{step}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={[styles.stepText, { color: colors.textMuted }]}>
                {exercise.instructions_en || 'Position yourself correctly and perform the movement with controlled form.'}
              </Text>
            )}
          </View>
        </View>
      </ScrollView>

      <Modal
        visible={previewVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewVisible(false)}
      >
        <View style={styles.previewBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setPreviewVisible(false)}
          />

          <TouchableOpacity
            style={styles.previewClose}
            activeOpacity={0.85}
            onPress={() => setPreviewVisible(false)}
          >
            <Ionicons name="close" size={22} color={P.white} />
          </TouchableOpacity>

          {imageUri ? (
            <View style={styles.previewImageWrap}>
              <OptimizedImage
                uri={imageUri}
                style={styles.previewImage}
                contentFit="contain"
              />
            </View>
          ) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontFamily: FONTS.heading,
    fontSize: 20,
    flex: 1,
    textAlign: 'center',
  },
  mediaCard: {
    width: '100%',
    height: 220,
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  mediaFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  pillThumb: {
    width: 16,
    height: 16,
    borderRadius: 4,
  },
  metaPillText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
  },
  ratingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    marginLeft: 'auto',
  },
  ratingText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
    color: '#D97706',
  },
  exerciseTitle: {
    fontFamily: FONTS.heading,
    fontSize: 26,
    lineHeight: 30,
    textTransform: 'capitalize',
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  infoTile: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  infoLabel: {
    fontFamily: FONTS.bodyBold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  infoValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tileThumb: {
    width: 18,
    height: 18,
    borderRadius: 4,
  },
  infoValue: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontFamily: FONTS.heading,
    fontSize: 20,
  },
  stepBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  stepCount: {
    fontFamily: FONTS.bodyBold,
    fontSize: 11,
  },
  stepsList: {
    gap: 12,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  stepNumber: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepNumberText: {
    fontFamily: FONTS.bodyBold,
    fontSize: 12,
  },
  stepText: {
    flex: 1,
    fontFamily: FONTS.body,
    fontSize: 14,
    lineHeight: 21,
  },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,21,24,0.96)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 56 : 26,
  },
  previewClose: {
    position: 'absolute',
    top: Platform.OS === 'ios' ? 56 : 22,
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  previewImageWrap: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  errorText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 18,
    marginTop: 16,
    marginBottom: 24,
  },
  backActionBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 14,
  },
  backActionBtnText: {
    fontFamily: FONTS.bodyBold,
    color: P.white,
    fontSize: 16,
  },
});
