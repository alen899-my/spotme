import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle } from 'react-native-svg';
import { FONTS } from '../../constants/theme';
import { useAnalyticsTheme } from './AnalyticsTheme';
import { AnalyticsRange, RANGES, CHART_COLORS, BODY_PART_COLORS } from './AnalyticsUI';

export const WORKOUT_CHART_COLORS = CHART_COLORS;
export const WORKOUT_BODY_COLORS = BODY_PART_COLORS;

export function Card({ children, style }: { children: React.ReactNode; style?: any }) {
  const { colors } = useAnalyticsTheme();
  return <View style={[s.card, { backgroundColor: colors.card, borderColor: colors.border }, style]}>{children}</View>;
}
export function CardHead({ title, subtitle, badge, right }: { icon?: string; iconColor?: string; title: string; subtitle?: string; badge?: string; right?: React.ReactNode }) {
  const { colors } = useAnalyticsTheme();
  return (
    <View style={s.cardHead}>
      <View style={s.headRow}>
        <Text style={[s.cardTitle, { color: colors.text }]}>{title}</Text>
        {!!badge && (
          <View style={[s.badgePill, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
            <Text style={[s.meta, { color: colors.textMuted }]}>{badge}</Text>
          </View>
        )}
      </View>
      {!!subtitle && <Text style={[s.subtitle, { color: colors.textMuted }]}>{subtitle}</Text>}
      {!!right && <View style={s.toolbar}>{right}</View>}
    </View>
  );
}
export function RangeChips({ value, onChange }: { value: AnalyticsRange; onChange: (value: AnalyticsRange) => void }) {
  const { colors } = useAnalyticsTheme();
  return <View style={[s.range, { backgroundColor: colors.inputBg }]}>{RANGES.map(r => <TouchableOpacity key={r.key} accessibilityRole="button" accessibilityState={{ selected: value === r.key }} onPress={() => onChange(r.key)} style={[s.rangeItem, value === r.key && { backgroundColor: colors.primary }]}><Text style={[s.rangeText, { color: value === r.key ? '#FFF' : colors.textMuted }]}>{r.label}</Text></TouchableOpacity>)}</View>;
}
export function SectionNav({ sections, active, onJump }: { sections: { key: string; label: string; icon: string }[]; active: string; onJump: (key: string) => void }) {
  const { colors } = useAnalyticsTheme();
  const scroll = useRef<any>(null);
  const positions = useRef<Record<string, number>>({});
  useEffect(() => { scroll.current?.scrollTo({ x: Math.max(0, (positions.current[active] || 0) - 16), animated: true }); }, [active]);
  return <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.tabs}>{sections.map(section => <TouchableOpacity key={section.key} onLayout={event => { positions.current[section.key] = event.nativeEvent.layout.x; }} accessibilityRole="tab" accessibilityState={{ selected: active === section.key }} onPress={() => onJump(section.key)} style={[s.tab, { borderBottomColor: active === section.key ? colors.text : 'transparent' }]}><Text style={[s.tabText, { color: active === section.key ? colors.text : colors.textMuted }]}>{section.label}</Text></TouchableOpacity>)}</ScrollView>;
}

interface SummaryProps { kpis: any; days: any[]; onSection: (section: string) => void }
export function WorkoutOverview({ kpis: k, days, onSection }: SummaryProps) {
  const { colors } = useAnalyticsTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 700;
  const max = Math.max(1, ...days.map(d => Number(d.count) || 0));
  const completion = Math.max(0, Math.min(100, Number(k.completionRate) || 0));
  const circumference = 2 * Math.PI * 54;
  const accent = colors.primary;
  const stats = [
    { icon: 'barbell-outline', label: 'Volume', value: `${Number(k.totalVolumeKg || 0).toLocaleString()} kg`, section: 'volume' },
    { icon: 'time-outline', label: 'Avg. session', value: `${Math.round(k.avgDurationMinutes || 0)} min`, section: 'pacing' },
    { icon: 'trophy-outline', label: 'Personal records', value: String(k.totalPrsHit || 0), section: 'prs' },
  ];
  return <>
    <View style={[s.overviewGrid, wide && s.overviewWide]}>
      <Card style={{ flex: wide ? 1.3 : undefined, marginBottom: 0 }}>
        <View style={s.headRow}><Text style={[s.cardTitle, { color: colors.text }]}>Activity</Text><TouchableOpacity onPress={() => onSection('rhythm')} accessibilityRole="button" accessibilityLabel="View training rhythm" style={s.link}><Ionicons name="arrow-forward-outline" size={18} color={colors.textMuted} /></TouchableOpacity></View>
        <View style={s.activityTotal}><Text style={[s.bigValue, { color: colors.text }]}>{k.totalWorkouts || 0}</Text><Text style={[s.subtitle, { color: colors.textMuted }]}>sessions</Text></View>
        <View style={s.bars}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day, i) => {
          const d = days.find(item => String(item.shortDay || item.day || '').toLowerCase().startsWith(day.toLowerCase()));
          const count = Math.max(0, Number(d?.count) || 0);
          return <View key={day} style={s.barColumn} accessibilityLabel={`${day}: ${count} sessions`}><View style={[s.barTrack, { backgroundColor: colors.inputBg }]}><View style={[s.barFill, { height: `${(count / max) * 100}%`, backgroundColor: count === max ? accent : colors.textDim }]} />{count > 0 && <Text style={[s.barCount, { color: colors.text }]}>{count}</Text>}</View><Text style={[s.day, { color: colors.textMuted }]}>{day}</Text></View>;
        })}</View>
      </Card>
      <View style={[s.statColumn, { flex: wide ? 0.8 : undefined }]}>{stats.map(stat => <TouchableOpacity key={stat.label} accessibilityRole="button" onPress={() => onSection(stat.section)} style={[s.statRow, { backgroundColor: colors.card, borderColor: colors.border }]}><View style={[s.statIcon, { backgroundColor: colors.inputBg }]}><Ionicons name={stat.icon as any} size={19} color={colors.textMuted} /></View><View style={{ flex: 1 }}><Text style={[s.statValue, { color: colors.text }]}>{stat.value}</Text><Text style={[s.subtitle, { color: colors.textMuted }]}>{stat.label}</Text></View><Ionicons name="chevron-forward" size={15} color={colors.textDim} /></TouchableOpacity>)}</View>
    </View>
    <Card>
      <CardHead title="Completion" badge={`${k.completedWorkouts || 0} of ${k.totalWorkouts || 0} sessions`} />
      <View style={s.completion}>
        <View style={s.ring}><Svg width={136} height={136} viewBox="0 0 136 136"><Circle cx={68} cy={68} r={54} fill="none" stroke={colors.inputBg} strokeWidth={12} /><Circle cx={68} cy={68} r={54} fill="none" stroke={accent} strokeWidth={12} strokeDasharray={`${circumference * completion / 100} ${circumference}`} strokeLinecap={completion > 0 ? 'round' : 'butt'} rotation={-90} origin="68, 68" /></Svg><View style={s.ringCenter}><Text style={[s.ringValue, { color: colors.text }]}>{Math.round(completion)}%</Text><Text style={[s.meta, { color: colors.textMuted }]}>completed</Text></View></View>
        <View style={s.completionStats}>{[
          [CHART_COLORS.sky, 'Training time', `${Math.round(k.totalDurationMinutes || 0)} min`],
          [CHART_COLORS.emerald, 'Sets logged', `${k.totalSets || 0}`],
          [CHART_COLORS.gold, 'Calories', `${Math.round(k.totalCaloriesBurned || 0)} kcal`],
        ].map(([color, label, value]) => <View key={label} style={s.legendRow}><View style={[s.dot, { backgroundColor: color }]} /><View style={{ flex: 1 }}><Text style={[s.meta, { color: colors.textMuted }]}>{label}</Text><Text style={[s.statValue, { color: colors.text }]}>{value}</Text></View></View>)}</View>
      </View>
    </Card>
    <Card><CardHead title="Your training" /><View style={s.headRow}><View><Text style={[s.subtitle, { color: colors.textMuted }]}>Longest streak</Text><Text style={[s.statValue, { color: colors.text }]}>{k.maxStreakRecorded || 0} days</Text></View><View><Text style={[s.subtitle, { color: colors.textMuted }]}>Exercises</Text><Text style={[s.statValue, { color: colors.text }]}>{k.uniqueExercisesCount || 0}</Text></View><TouchableOpacity onPress={() => onSection('progress')} accessibilityRole="button" style={[s.explore, { backgroundColor: colors.inputBg }]}><Text style={[s.rangeText, { color: colors.text }]}>View lifts</Text><Ionicons name="arrow-forward" size={15} color={colors.text} /></TouchableOpacity></View></Card>
  </>;
}
const s = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: 1, padding: 18, marginBottom: 14, overflow: 'hidden' },
  cardHead: { marginBottom: 16, gap: 5 }, headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  cardTitle: { fontFamily: FONTS.bodySemiBold, fontSize: 16, flexShrink: 1 },
  badgePill: { borderRadius: 8, borderWidth: 1, paddingHorizontal: 8, paddingVertical: 3 },
  meta: { fontFamily: FONTS.bodySemiBold, fontSize: 11 }, subtitle: { fontFamily: FONTS.body, fontSize: 12, lineHeight: 18 },
  toolbar: { marginTop: 8, alignSelf: 'flex-start', maxWidth: '100%' },
  range: { flexDirection: 'row', padding: 4, borderRadius: 14 }, rangeItem: { flex: 1, minHeight: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 10 }, rangeText: { fontFamily: FONTS.bodySemiBold, fontSize: 12 },
  tabs: { gap: 24 }, tab: { minHeight: 48, justifyContent: 'center', borderBottomWidth: 2 }, tabText: { fontFamily: FONTS.bodySemiBold, fontSize: 13 },
  overviewGrid: { gap: 12, marginBottom: 16 }, overviewWide: { flexDirection: 'row', alignItems: 'stretch' }, statColumn: { gap: 10 },
  link: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }, activityTotal: { flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 2 }, bigValue: { fontFamily: FONTS.bodySemiBold, fontSize: 36 },
  bars: { flexDirection: 'row', gap: 9, marginTop: 18 }, barColumn: { flex: 1, alignItems: 'center', gap: 9 }, barTrack: { height: 110, width: '100%', borderRadius: 15, overflow: 'hidden', justifyContent: 'flex-end', alignItems: 'center' }, barFill: { width: '100%', borderRadius: 15 }, barCount: { position: 'absolute', top: 10, fontSize: 11, fontFamily: FONTS.bodySemiBold }, day: { fontSize: 10, fontFamily: FONTS.body },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 18, borderWidth: 1, minHeight: 78 }, statIcon: { width: 38, height: 38, borderRadius: 14, justifyContent: 'center', alignItems: 'center' }, statValue: { fontFamily: FONTS.bodySemiBold, fontSize: 17 },
  completion: { flexDirection: 'row', alignItems: 'center', gap: 18, flexWrap: 'wrap' }, ring: { width: 136, height: 136 }, ringCenter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }, ringValue: { fontFamily: FONTS.bodySemiBold, fontSize: 27 }, completionStats: { flex: 1, minWidth: 100, gap: 15 }, legendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 }, dot: { width: 5, height: 5, borderRadius: 3 }, explore: { minHeight: 44, paddingHorizontal: 14, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
