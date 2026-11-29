import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, FlatList,
  TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { FONTS } from '../../../constants/theme';
import { useTheme } from '../../../contexts/ThemeContext';
import { useToast } from '../../../contexts/ToastContext';
import { API_URL } from '../../../utils/api';
import { getToken } from '../../../utils/tokenStorage';
import { useUnits } from '../../../contexts/UnitContext';
import { formatWeightValue, weightUnit } from '../../../utils/units';



export default function GenerateReportScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { showToast } = useToast();
  const { unitSystem } = useUnits();
  const [workouts, setWorkouts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [generatingIds, setGeneratingIds] = useState<Set<number>>(new Set());

  const fetch = useCallback(async () => {
    try {
      setLoading(true);
      const token = await getToken();
      const res = await axios.get(`${API_URL}/daily/reports/pending-workouts`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setWorkouts(res.data);
    } catch (err) {
      console.error('Failed to load pending workouts:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { fetch(); }, [fetch]));

  const handleGenerate = async (workoutId: number) => {
    if (generatingIds.has(workoutId)) return;
    setGeneratingIds(prev => new Set(prev).add(workoutId));
    try {
      const token = await getToken();
      await axios.post(`${API_URL}/daily/workouts/${workoutId}/generate-report`, {}, {
        headers: { Authorization: `Bearer ${token}` }
      });
      showToast('Report generating...', 'info');
      setTimeout(() => {
        router.back();
      }, 500);
    } catch (err: any) {
      showToast(err.response?.data?.error || 'Failed to generate report', 'error');
      setGeneratingIds(prev => {
        const next = new Set(prev);
        next.delete(workoutId);
        return next;
      });
    }
  };

  const s = makeStyles(colors);

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={s.container}>
      <View style={[s.header, { backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border, paddingTop: 12, paddingBottom: 10 }]}>
        <TouchableOpacity onPress={() => router.back()} style={[s.backBtn, { backgroundColor: isDark ? colors.inputBg : '#F1F5F9', borderWidth: 1, borderColor: colors.border }]}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </TouchableOpacity>
        <Text style={[s.headerTitle, { color: colors.text }]}>Generate Report</Text>
        <View style={{ flex: 1 }} />
      </View>

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : workouts.length === 0 ? (
        <View style={s.center}>
          <MaterialCommunityIcons name="check-circle-outline" size={56} color={colors.primary} />
          <Text style={[s.emptyText, { color: colors.text }]}>All caught up</Text>
          <Text style={[s.emptySub, { color: colors.textMuted }]}>Every completed workout has a report.</Text>
        </View>
      ) : (
        <FlatList
          data={workouts}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={s.list}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <Text style={[s.hint, { color: colors.textMuted }]}>
              Select a completed workout to create its report
            </Text>
          }
          renderItem={({ item }) => {
            const isGenerating = generatingIds.has(item.id);
            return (
              <TouchableOpacity
                style={[s.card, { backgroundColor: colors.card, borderColor: colors.border, opacity: isGenerating ? 0.6 : 1 }]}
                onPress={() => handleGenerate(item.id)}
                disabled={isGenerating}
                activeOpacity={0.75}
              >
                <View style={s.cardInfo}>
                  <Text style={[s.cardTitle, { color: colors.text }]}>
                    {item.title || `Workout ${item.workout_date}`}
                  </Text>
                  <Text style={[s.cardDate, { color: colors.textMuted }]}>
                    {item.workout_date}{item.workout_time ? ` • ${item.workout_time}` : ''}
                  </Text>
                  {(item.total_duration_seconds || item.total_volume) ? (
                    <View style={s.statsRow}>
                      {item.total_duration_seconds ? (
                        <View style={[s.statChip, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC' }]}>
                          <Text style={[s.stat, { color: colors.textMuted }]}>
                            {Math.round(item.total_duration_seconds / 60)} min
                          </Text>
                        </View>
                      ) : null}
                      {item.total_volume ? (
                        <View style={[s.statChip, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F8FAFC' }]}>
                          <Text style={[s.stat, { color: colors.textMuted }]}>
                            {formatWeightValue(Math.round(Number(item.total_volume)), unitSystem)} {weightUnit(unitSystem)}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}
                </View>
                <View style={[s.generateBtn, {
                  backgroundColor: isGenerating
                    ? (isDark ? 'rgba(245,158,11,0.14)' : 'rgba(245,158,11,0.1)')
                    : colors.primary
                }]}>
                  {isGenerating ? (
                    <ActivityIndicator size="small" color="#F59E0B" />
                  ) : (
                    <Text style={s.generateBtnText}>Generate</Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const makeStyles = (colors: any) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingBottom: 8, gap: 12,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 10,
    justifyContent: 'center', alignItems: 'center',
  },
  headerTitle: { fontFamily: FONTS.heading, fontSize: 20, letterSpacing: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, paddingHorizontal: 32 },
  emptyText: { fontFamily: FONTS.heading, fontSize: 20, marginTop: 12 },
  emptySub: { fontFamily: FONTS.body, fontSize: 13, textAlign: 'center', lineHeight: 20 },
  hint: { fontFamily: FONTS.body, fontSize: 12, marginBottom: 16, paddingHorizontal: 4 },
  list: { padding: 16, paddingBottom: 40 },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderRadius: 20, borderWidth: 1, padding: 16, marginBottom: 12,
  },
  cardInfo: { flex: 1, gap: 3 },
  cardTitle: { fontFamily: FONTS.bodyBold, fontSize: 15 },
  cardDate: { fontFamily: FONTS.body, fontSize: 12 },
  statsRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  statChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  stat: { fontFamily: FONTS.bodyBold, fontSize: 11 },
  generateBtn: {
    paddingHorizontal: 14, paddingVertical: 9, borderRadius: 12,
    justifyContent: 'center', alignItems: 'center',
  },
  generateBtnText: { fontFamily: FONTS.bodyBold, fontSize: 12, color: '#FFFFFF' },
});
