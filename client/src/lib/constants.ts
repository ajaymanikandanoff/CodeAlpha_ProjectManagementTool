import { useTheme } from '../context/ThemeContext';

export const ACCENT_COLORS = [
  { hex: '#4F46E5', label: 'Indigo' },
  { hex: '#0EA5E9', label: 'Sky' },
  { hex: '#10B981', label: 'Emerald' },
  { hex: '#F59E0B', label: 'Amber' },
  { hex: '#EC4899', label: 'Pink' },
  { hex: '#8B5CF6', label: 'Violet' },
];

export function useChartTooltipStyle() {
  const { theme } = useTheme();
  return theme === 'dark'
    ? {
        backgroundColor: '#141925',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: '12px',
        color: '#F8FAFC',
        fontSize: '12px',
      }
    : {
        backgroundColor: '#FFFFFF',
        border: '1px solid rgba(15,23,42,0.1)',
        borderRadius: '12px',
        color: '#0F172A',
        fontSize: '12px',
        boxShadow: '0 10px 25px -5px rgba(15,23,42,0.1)',
      };
}

export function toLocalDateKey(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
