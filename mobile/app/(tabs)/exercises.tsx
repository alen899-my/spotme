import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Dimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Body, { ExtendedBodyPart, Slug } from 'react-native-body-highlighter';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { FONTS } from '../../constants/theme';
import { P, scale, vs } from '../../constants/homeTheme';
import { useTheme } from '../../contexts/ThemeContext';
import { API_URL } from '../../utils/api';
import { getToken } from '../../utils/tokenStorage';
import ExerciseBrowser from '../../components/exercises/ExerciseBrowser';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const H_PADDING = 16;
const CATEGORIES_CACHE_KEY = 'spotme_exercise_categories_v1';

const ACCENTS: Record<string, { gradient: [string, string]; glow: string }> = {
  back: { gradient: [P.ctaDeep, P.ctaDark], glow: 'rgba(247,203,22,0.18)' },
  chest: { gradient: [P.cta, P.ctaDark], glow: 'rgba(255,255,255,0.10)' },
  waist: { gradient: [P.ctaDark, P.ctaDeep], glow: 'rgba(247,203,22,0.14)' },
  'upper legs': { gradient: [P.cta, P.ctaDeep], glow: 'rgba(247,203,22,0.16)' },
  'lower legs': { gradient: [P.ctaDark, P.cta], glow: 'rgba(255,255,255,0.10)' },
  shoulders: { gradient: [P.ctaDeep, P.cta], glow: 'rgba(247,203,22,0.20)' },
  'upper arms': { gradient: [P.ctaDark, P.ctaDeep], glow: 'rgba(255,255,255,0.10)' },
  'lower arms': { gradient: [P.cta, P.ctaDark], glow: 'rgba(247,203,22,0.14)' },
  neck: { gradient: [P.ctaDeep, P.ctaDark], glow: 'rgba(247,203,22,0.16)' },
  cardio: { gradient: [P.cta, P.ctaDeep], glow: 'rgba(255,255,255,0.08)' },
};

const accentFor = (category?: string | null) =>
  ACCENTS[category?.toLowerCase() ?? ''] ?? { gradient: [P.cta, P.ctaDark] as [string, string], glow: 'rgba(247,203,22,0.14)' };

const BODY_CATEGORY_MAP: Record<string, { label: string; categories: string[] }> = {
  chest: { label: 'Chest', categories: ['chest'] },
  'upper-back': { label: 'Upper Back', categories: ['back'] },
  'lower-back': { label: 'Lower Back', categories: ['back'] },
  trapezius: { label: 'Traps', categories: ['back', 'shoulders'] },
  deltoids: { label: 'Shoulders', categories: ['shoulders'] },
  biceps: { label: 'Biceps', categories: ['upper arms'] },
  triceps: { label: 'Triceps', categories: ['upper arms'] },
  forearm: { label: 'Forearms', categories: ['lower arms'] },
  abs: { label: 'Abs', categories: ['waist'] },
  obliques: { label: 'Obliques', categories: ['waist'] },
  gluteal: { label: 'Glutes', categories: ['upper legs'] },
  quadriceps: { label: 'Quads', categories: ['upper legs'] },
  hamstring: { label: 'Hamstrings', categories: ['upper legs'] },
  adductors: { label: 'Adductors', categories: ['upper legs'] },
  calves: { label: 'Calves', categories: ['lower legs'] },
  neck: { label: 'Neck', categories: ['neck'] },
};

const formatLabel = (value?: string | null) =>
  (value || '')
    .split(' ')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

export default function ExercisesScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, isDark } = useTheme();

  const [viewMode, setViewMode] = useState<'categories' | 'exercises'>('categories');
  const [drilldownCategory, setDrilldownCategory] = useState<string | null>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [loadingCats, setLoadingCats] = useState(true);
  const [catError, setCatError] = useState(false);
  const [bodySide, setBodySide] = useState<'front' | 'back'>('front');
  const [bodyGender, setBodyGender] = useState<'male' | 'female'>('male');
  const [selectedMuscles, setSelectedMuscles] = useState<Slug[]>([]);
  const [selectedRegion, setSelectedRegion] = useState<{ slug: Slug; label: string; categories: string[] } | null>(null);
  const [regionModalVisible, setRegionModalVisible] = useState(false);
  const [query, setQuery] = useState('');

  const fetchCategories = useCallback(async () => {
    setCatError(false);
    try {
      const cached = await AsyncStorage.getItem(CATEGORIES_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCategories(parsed);
          setLoadingCats(false);
        }
      }
      const res = await axios.get(`${API_URL}/exercises/categories`);
      setCategories(res.data);
      AsyncStorage.setItem(CATEGORIES_CACHE_KEY, JSON.stringify(res.data)).catch(() => {});
    } catch {
      if (categories.length === 0) setCatError(true);
    } finally {
      setLoadingCats(false);
    }
  }, []);

  useEffect(() => { fetchCategories(); }, [fetchCategories]);

  useEffect(() => {
    const fetchBodyProfile = async () => {
      try {
        const token = await getToken();
        if (!token) return;
        const res = await axios.get(`${API_URL}/daily/dashboard`, { headers: { Authorization: `Bearer ${token}` } });
        const gender = String(res.data?.user?.gender || '').toLowerCase();
        if (gender === 'male' || gender === 'female') setBodyGender(gender);
      } catch {}
    };
    fetchBodyProfile();
  }, []);

  const handleCategoryPress = (category: string) => {
    setViewMode('exercises');
    setDrilldownCategory(category);
    setRegionModalVisible(false);
  };

  const handleBack = () => {
    setViewMode('categories');
    setDrilldownCategory(null);
    setQuery('');
  };

  const handleBodyPartPress = (part: ExtendedBodyPart) => {
    const slug = part.slug as Slug | undefined;
    if (!slug) return;
    const region = BODY_CATEGORY_MAP[String(slug)];
    if (!region) return;
    setSelectedMuscles([slug]);
    setSelectedRegion({ slug, label: region.label, categories: Array.from(new Set(region.categories)) });
    setRegionModalVisible(true);
  };

  const highlightedBodyParts: ExtendedBodyPart[] = selectedMuscles.map((slug) => ({ slug, intensity: 3 as const }));
  const modalCategories = (selectedRegion?.categories || []).map((category) => {
    const match = categories.find((item) => item.category?.toLowerCase() === category.toLowerCase());
    return { key: category, label: formatLabel(category), count: match?.exercise_count ?? null };
  });

  const renderBodyExplorer = () => (
    <View style={styles.bodySection}>
      <View style={styles.bodySectionHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.bodySectionTitle, { color: colors.text }]}>Tap a muscle group</Text>
          <Text style={[styles.bodySectionSub, { color: colors.textMuted }]}>Select any body area to open its exercises</Text>
        </View>
        <View style={[styles.toggleTrack, { backgroundColor: isDark ? '#1A1A1A' : '#E2E8F0' }]}>
          {(['front', 'back'] as const).map((side) => (
            <TouchableOpacity
              key={side}
              onPress={() => setBodySide(side)}
              style={[styles.toggleBtn, bodySide === side && { backgroundColor: colors.primary }]}
              activeOpacity={0.85}
            >
              <Text style={[styles.toggleTxt, { color: isDark ? colors.textMuted : '#475569' }, bodySide === side && { color: '#FFFFFF' }]}>
                {side.charAt(0).toUpperCase() + side.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={[styles.bodyExplorerCard, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderColor: colors.border }]}>
        <View style={styles.bodyWrap} onStartShouldSetResponder={() => true}>
          <Body
            data={highlightedBodyParts}
            gender={bodyGender}
            side={bodySide}
            scale={1.25}
            colors={['#F7CB1644', '#F7CB16AA', '#F7CB16']}
            defaultFill={isDark ? '#222222' : '#CBD5E1'}
            defaultStroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.12)'}
            defaultStrokeWidth={0.5}
            onBodyPartPress={handleBodyPartPress}
          />
        </View>
        <Text style={[styles.bodyHint, { color: colors.textMuted }]}>
          Tap any highlighted region to browse matching exercises
        </Text>
      </View>
    </View>
  );

  const renderCategoryState = () => (
    <View style={styles.sectionContent}>
      {catError ? (
        <View style={styles.centeredMsg}>
          <View style={[styles.messageIconWrap, { backgroundColor: isDark ? colors.inputBg : P.sunLight, borderColor: isDark ? colors.border : 'rgba(37,150,190,0.16)' }]}>
            <Ionicons name="cloud-offline-outline" size={30} color={isDark ? colors.primary : P.ctaDark} />
          </View>
          <Text style={[styles.msgTitle, { color: isDark ? colors.text : P.ink }]}>Could not load categories</Text>
          <Text style={[styles.msgText, { color: isDark ? colors.textMuted : P.muted }]}>Please try again and we will pull the exercise library back in.</Text>
          <TouchableOpacity onPress={fetchCategories} style={[styles.retryBtn, { backgroundColor: colors.primary }]}>
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        renderBodyExplorer()
      )}
    </View>
  );

  const title = viewMode === 'exercises' ? (drilldownCategory ? formatLabel(drilldownCategory) : 'All Exercises') : 'Exercises';
  const subtitle = viewMode === 'exercises'
    ? 'Tap any exercise to view details'
    : (!loadingCats && categories.length > 0 ? `${categories.length} muscle categories` : 'Interactive body explorer');

  const renderCleanHeader = (showBack: boolean) => (
    <View style={[styles.cleanHeader, { paddingTop: vs(12), borderBottomColor: colors.border, backgroundColor: colors.bg }]}>
      <View style={styles.headerTitleRow}>
        {showBack && (
          <TouchableOpacity
            onPress={handleBack}
            style={[styles.backBtn, { backgroundColor: isDark ? colors.inputBg : '#F1F5F9', borderColor: colors.border }]}
          >
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </TouchableOpacity>
        )}
        <View style={styles.headerTextWrap}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.headerSub, { color: colors.textMuted }]}>{subtitle}</Text>
        </View>
      </View>
      {!showBack && (
        <TouchableOpacity
          onPress={() => { setDrilldownCategory(null); setViewMode('exercises'); }}
          style={[styles.browseAllBtn, { backgroundColor: isDark ? 'rgba(37,150,190,0.16)' : '#E0F2FE' }]}
          activeOpacity={0.8}
        >
          <Text style={[styles.browseAllText, { color: colors.primary }]}>Browse All</Text>
          <Ionicons name="arrow-forward" size={13} color={colors.primary} />
        </TouchableOpacity>
      )}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.bg }]}>
      {viewMode === 'categories' && (
        <ScrollView contentContainerStyle={[styles.scrollContent, { flexGrow: 1, paddingBottom: Math.max(insets.bottom + 24, 64) }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {renderCleanHeader(false)}
          {renderCategoryState()}
        </ScrollView>
      )}

      {viewMode === 'exercises' && (
        <View style={{ flex: 1 }}>
          {renderCleanHeader(true)}
          <ExerciseBrowser
            apiEndpoint="/exercises"
            variant="browse"
            drilldownCategory={drilldownCategory}
            onSelectExercise={(exercise) => router.push(`/exercises/${exercise.id}`)}
          />
        </View>
      )}

      <Modal visible={regionModalVisible} transparent animationType="fade" onRequestClose={() => setRegionModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <TouchableOpacity activeOpacity={1} onPress={() => setRegionModalVisible(false)} style={StyleSheet.absoluteFill} />
          <View style={[styles.modalCard, { backgroundColor: isDark ? colors.card : '#FFFFFF', borderWidth: 1, borderColor: colors.border }]}>
            <View style={[styles.modalHandle, { backgroundColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' }]} />
            <Text style={[styles.modalTitle, { color: colors.text }]}>{selectedRegion?.label || 'Muscle Group'}</Text>
            <Text style={[styles.modalSub, { color: colors.textMuted }]}>Choose a category to view exercises</Text>
            {modalCategories.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={[styles.modalCategoryBtn, { backgroundColor: isDark ? colors.inputBg : '#F8FAFC', borderColor: colors.border }]}
                activeOpacity={0.86}
                onPress={() => handleCategoryPress(item.key)}
              >
                <View>
                  <Text style={[styles.modalCategoryTitle, { color: colors.text }]}>{item.label}</Text>
                  <Text style={[styles.modalCategoryCount, { color: colors.textMuted }]}>{item.count !== null ? `${item.count} exercises` : 'Open category'}</Text>
                </View>
                <View style={[styles.modalArrow, { backgroundColor: colors.primary }]}>
                  <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
                </View>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  cleanHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: scale(16),
    paddingBottom: vs(14),
    borderBottomWidth: 1,
    gap: 12,
  },
  headerTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  headerTextWrap: { flexShrink: 1 },
  headerTitle: { fontFamily: FONTS.heading, fontSize: scale(32), letterSpacing: -1, lineHeight: scale(34) },
  headerSub: { fontFamily: FONTS.body, fontSize: scale(12), marginTop: vs(2) },
  backBtn: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  browseAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  browseAllText: { fontFamily: FONTS.bodyBold, fontSize: 12 },

  bodySection: { marginBottom: 18 },
  bodySectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
  bodySectionTitle: { fontFamily: FONTS.heading, fontSize: 22, letterSpacing: 0.2 },
  bodySectionSub: { fontFamily: FONTS.body, fontSize: 12, marginTop: 2 },
  toggleTrack: { flexDirection: 'row', borderRadius: 20, padding: 3, gap: 2 },
  toggleBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 16 },
  toggleTxt: { fontFamily: FONTS.bodyBold, fontSize: 12 },
  bodyExplorerCard: { borderRadius: 20, borderWidth: 1, paddingVertical: 12, paddingHorizontal: 12, alignItems: 'center' },
  bodyWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  bodyHint: { fontFamily: FONTS.body, fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 8 },

  scrollContent: { paddingBottom: 32, flexGrow: 1 },
  sectionContent: { paddingHorizontal: H_PADDING, paddingTop: 12 },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', paddingHorizontal: 22 },
  modalCard: { borderRadius: 24, paddingHorizontal: 18, paddingTop: 14, paddingBottom: 18 },
  modalHandle: { alignSelf: 'center', width: 46, height: 4, borderRadius: 999, marginBottom: 14 },
  modalTitle: { fontFamily: FONTS.heading, fontSize: 26, textAlign: 'center' },
  modalSub: { fontFamily: FONTS.body, fontSize: 13, textAlign: 'center', marginTop: 4, marginBottom: 16 },
  modalCategoryBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 14, marginBottom: 10 },
  modalCategoryTitle: { fontFamily: FONTS.bodyBold, fontSize: 15 },
  modalCategoryCount: { fontFamily: FONTS.body, fontSize: 12, marginTop: 2 },
  modalArrow: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },

  centeredMsg: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 10 },
  messageIconWrap: { width: 62, height: 62, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  msgTitle: { fontFamily: FONTS.heading, fontSize: 24, textAlign: 'center', letterSpacing: 0.3 },
  msgText: { fontFamily: FONTS.bodySemiBold, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  retryBtn: { marginTop: 6, paddingHorizontal: 26, paddingVertical: 12, borderRadius: 14 },
  retryText: { fontFamily: FONTS.bodyBold, fontSize: 14, color: P.white },
});
