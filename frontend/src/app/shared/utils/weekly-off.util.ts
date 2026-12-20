export interface WeeklyOffOption {
  value: string;
  label: string;
}

export const WEEKLY_OFF_OPTIONS: WeeklyOffOption[] = [
  { value: 'SundayOnly', label: '6-Day Week: Sunday Only Off (Mon – Sat Working)' },
  { value: 'MondayOnly', label: '6-Day Week: Monday Only Off (Tue – Sun Working)' },
  { value: 'TuesdayOnly', label: '6-Day Week: Tuesday Only Off (Wed – Mon Working)' },
  { value: 'WednesdayOnly', label: '6-Day Week: Wednesday Only Off (Thu – Tue Working)' },
  { value: 'ThursdayOnly', label: '6-Day Week: Thursday Only Off (Fri – Wed Working)' },
  { value: 'FridayOnly', label: '6-Day Week: Friday Only Off (Sat – Thu Working)' },
  { value: 'SaturdayOnly', label: '6-Day Week: Saturday Only Off (Sun – Fri Working)' },
  { value: 'SaturdaySunday', label: '5-Day Week: Saturday & Sunday Off (Mon – Fri Working)' },
  { value: 'SundayFriday', label: '5-Day Week: Friday & Sunday Off' },
  { value: 'SecondFourthSaturday', label: 'CBSE/ICSE: 2nd & 4th Saturday + All Sundays Off' },
  { value: 'NoWeeklyOff', label: 'All 7 Days Working (No Weekly Off)' }
];

export function isWeeklyOffDate(dateInput: Date | string, pattern?: string | null): boolean {
  const date = dateInput instanceof Date
    ? dateInput
    : new Date(`${String(dateInput).substring(0, 10)}T00:00:00`);
  if (isNaN(date.getTime())) return false;

  const p = (pattern || 'SundayOnly').trim();
  const dayOfWeek = date.getDay(); // 0=Sun, 1=Mon, ..., 6=Sat

  switch (p) {
    case 'NoWeeklyOff':
    case 'AllWorking':
    case 'None':
      return false;
    case 'SundayOnly':
      return dayOfWeek === 0;
    case 'MondayOnly':
      return dayOfWeek === 1;
    case 'TuesdayOnly':
      return dayOfWeek === 2;
    case 'WednesdayOnly':
      return dayOfWeek === 3;
    case 'ThursdayOnly':
      return dayOfWeek === 4;
    case 'FridayOnly':
      return dayOfWeek === 5;
    case 'SaturdayOnly':
      return dayOfWeek === 6;
    case 'SaturdaySunday':
      return dayOfWeek === 6 || dayOfWeek === 0;
    case 'SundayFriday':
      return dayOfWeek === 0 || dayOfWeek === 5;
    case 'SecondFourthSaturday': {
      if (dayOfWeek === 0) return true;
      if (dayOfWeek === 6) {
        const satIndex = Math.ceil(date.getDate() / 7);
        return satIndex === 2 || satIndex === 4;
      }
      return false;
    }
    default: {
      if (p.startsWith('Custom:')) {
        const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const code = names[dayOfWeek].toLowerCase();
        const tokens = p.slice(7).split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
        return tokens.some(t => t.startsWith(code));
      }
      return dayOfWeek === 0;
    }
  }
}

export function getWeeklyOffShortLabel(pattern?: string | null): string {
  const found = WEEKLY_OFF_OPTIONS.find(o => o.value === (pattern || 'SundayOnly'));
  return found ? found.label : 'Sunday Only Off';
}
