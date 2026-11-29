import React from 'react';
import { useTheme } from '../../contexts/ThemeContext';

export function WorkoutAnalyticsTheme({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

// Use the same app theme as every other screen.
export const useAnalyticsTheme = useTheme;
