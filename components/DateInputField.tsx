import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { GlassModal } from '@/components/GlassSurface';
import { formatSlotDate } from '@/constants/format';
import { useTheme } from '@/contexts/ThemeContext';

export interface DateInputFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  helperText?: string;
  error?: string | null;
  disabled?: boolean;
  required?: boolean;
  minDate?: string;
  maxDate?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getManilaTodayParts(): { year: number; month: number; day: number; iso: string } {
  const iso = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [yStr, mStr, dStr] = iso.split('-');
  return {
    year: Number.parseInt(yStr ?? '2026', 10),
    month: Number.parseInt(mStr ?? '1', 10) - 1,
    day: Number.parseInt(dStr ?? '1', 10),
    iso,
  };
}

function parseIsoParts(
  iso: string | undefined
): { year: number; month: number; day: number } | null {
  if (!iso || !ISO_DATE_RE.test(iso)) return null;
  const [yStr, mStr, dStr] = iso.split('-');
  const year = Number.parseInt(yStr ?? '', 10);
  const month = Number.parseInt(mStr ?? '', 10) - 1;
  const day = Number.parseInt(dStr ?? '', 10);
  if (
    Number.isNaN(year) ||
    Number.isNaN(month) ||
    Number.isNaN(day) ||
    month < 0 ||
    month > 11 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }
  return { year, month, day };
}

function formatIsoDate(year: number, monthIndex: number, day: number): string {
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

interface CalendarCell {
  key: string;
  day: number | null;
  iso: string | null;
}

/**
 * Interactive native calendar picker modal (Android & iOS) replacing manual
 * YYYY-MM-DD text typing with elderly-friendly touch targets and fast year/month jumps.
 */
export function DateInputField({
  label,
  value,
  onChange,
  placeholder = 'Select a date',
  helperText,
  error = null,
  disabled = false,
  required = false,
  minDate,
  maxDate,
}: DateInputFieldProps) {
  const { colors, isDark } = useTheme();
  const [open, setOpen] = useState(false);

  const initialParts = parseIsoParts(value) ?? getManilaTodayParts();
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);
  const [pickerView, setPickerView] = useState<'days' | 'months' | 'years'>('days');

  const today = useMemo(() => getManilaTodayParts(), []);
  const yearList = useMemo(() => {
    const startYear = today.year + 10;
    const items: number[] = [];
    for (let y = startYear; y >= 1900; y -= 1) {
      items.push(y);
    }
    return items;
  }, [today.year]);

  const calendarCells = useMemo<CalendarCell[]>(() => {
    const firstWeekday = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();
    const cells: CalendarCell[] = [];

    for (let i = 0; i < firstWeekday; i += 1) {
      cells.push({ key: `pad-start-${i}`, day: null, iso: null });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        key: `day-${viewYear}-${viewMonth}-${day}`,
        day,
        iso: formatIsoDate(viewYear, viewMonth, day),
      });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ key: `pad-end-${cells.length}`, day: null, iso: null });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const weeks = useMemo<CalendarCell[][]>(() => {
    const rows: CalendarCell[][] = [];
    for (let i = 0; i < calendarCells.length; i += 7) {
      rows.push(calendarCells.slice(i, i + 7));
    }
    return rows;
  }, [calendarCells]);

  function handleOpen() {
    if (disabled) return;
    const base = parseIsoParts(value) ?? getManilaTodayParts();
    setViewYear(base.year);
    setViewMonth(base.month);
    setPickerView('days');
    setOpen(true);
  }

  function handlePrevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => Math.max(1900, y - 1));
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function handleNextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => Math.min(today.year + 10, y + 1));
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function isIsoDisabled(iso: string | null): boolean {
    if (!iso) return true;
    if (minDate && iso < minDate) return true;
    if (maxDate && iso > maxDate) return true;
    return false;
  }

  const inputBg = !disabled
    ? isDark
      ? 'rgba(15, 23, 42, 0.48)'
      : 'rgba(255, 255, 255, 0.68)'
    : isDark
      ? 'rgba(15, 23, 42, 0.28)'
      : 'rgba(241, 245, 249, 0.65)';

  const borderClass = error
    ? 'border-red-600 dark:border-red-500'
    : open
      ? 'border-primary'
      : 'border-border-strong';

  const resolvedDisplay = ISO_DATE_RE.test(value) ? formatSlotDate(value) : '';

  return (
    <View className="gap-1.5">
      <Text className="text-sm font-semibold text-ink">
        {label}
        {required ? <Text className="text-red-600 dark:text-red-400"> *</Text> : null}
      </Text>

      <View
        style={{ backgroundColor: inputBg }}
        className={`min-h-[48px] flex-row items-center justify-between rounded-xl border px-3.5 py-2.5 ${borderClass} ${
          disabled ? 'opacity-65' : ''
        }`}
      >
        <Pressable
          onPress={handleOpen}
          disabled={disabled}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled, expanded: open }}
          className="flex-1 flex-row items-center gap-2.5 pr-2"
        >
          <MaterialIcons name="calendar-today" size={18} color={colors.primary} />
          <Text
            numberOfLines={1}
            className={`flex-1 text-base font-medium ${
              resolvedDisplay ? 'text-ink' : 'text-ink-subtle'
            }`}
          >
            {resolvedDisplay || placeholder}
          </Text>
        </Pressable>

        <View className="flex-row items-center gap-1">
          {value && !disabled ? (
            <Pressable
              onPress={() => onChange('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={`Clear ${label}`}
              className="p-1"
            >
              <MaterialIcons name="close" size={18} color={colors.inkSubtle} />
            </Pressable>
          ) : null}
          <Pressable
            onPress={handleOpen}
            disabled={disabled}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`Open calendar for ${label}`}
          >
            <MaterialIcons name="keyboard-arrow-down" size={22} color={colors.inkMuted} />
          </Pressable>
        </View>
      </View>

      {error ? (
        <Text className="text-xs font-medium text-red-700 dark:text-red-400">{error}</Text>
      ) : helperText ? (
        <Text className="text-xs text-ink-subtle">{helperText}</Text>
      ) : null}

      <GlassModal
        visible={open}
        onRequestClose={() => setOpen(false)}
        maxWidth={420}
        padding={18}
      >
        <View className="gap-4">
          {/* Header */}
          <View className="flex-row items-center justify-between border-b border-border pb-3">
            <View className="flex-1 pr-2">
              <Text className="text-base font-bold text-ink">{label}</Text>
              <Text className="text-xs text-ink-muted">
                Tap a day, or tap the month/year header to jump quickly.
              </Text>
            </View>
            <Pressable
              onPress={() => setOpen(false)}
              accessibilityRole="button"
              accessibilityLabel={`Close ${label} picker`}
              hitSlop={8}
              className="rounded-full p-1"
            >
              <MaterialIcons name="close" size={20} color={colors.inkMuted} />
            </Pressable>
          </View>

          {/* Month / Year Navigation Bar */}
          <View className="flex-row items-center justify-between gap-2">
            <Pressable
              onPress={handlePrevMonth}
              disabled={pickerView !== 'days'}
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              className={`h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted ${
                pickerView !== 'days' ? 'opacity-40' : ''
              }`}
            >
              <MaterialIcons name="chevron-left" size={22} color={colors.ink} />
            </Pressable>

            <Pressable
              onPress={() =>
                setPickerView((prev) =>
                  prev === 'days' ? 'years' : prev === 'years' ? 'months' : 'days'
                )
              }
              accessibilityRole="button"
              accessibilityLabel="Switch between calendar, month, and year selector"
              className="flex-row items-center gap-1.5 rounded-full border border-primary-200 bg-primary-50 px-4 py-2"
            >
              <Text className="text-sm font-extrabold text-primary">
                {MONTH_NAMES[viewMonth]} {viewYear}
              </Text>
              <MaterialIcons
                name={pickerView === 'days' ? 'arrow-drop-down' : 'calendar-today'}
                size={18}
                color={colors.primary}
              />
            </Pressable>

            <Pressable
              onPress={handleNextMonth}
              disabled={pickerView !== 'days'}
              accessibilityRole="button"
              accessibilityLabel="Next month"
              className={`h-10 w-10 items-center justify-center rounded-xl border border-border bg-surface-muted ${
                pickerView !== 'days' ? 'opacity-40' : ''
              }`}
            >
              <MaterialIcons name="chevron-right" size={22} color={colors.ink} />
            </Pressable>
          </View>

          {pickerView === 'years' ? (
            <View style={{ height: 260 }}>
              <FlatList
                data={yearList}
                keyExtractor={(y) => String(y)}
                numColumns={3}
                showsVerticalScrollIndicator
                columnWrapperStyle={{ gap: 8, marginBottom: 8 }}
                renderItem={({ item: yr }) => {
                  const selected = yr === viewYear;
                  return (
                    <Pressable
                      onPress={() => {
                        setViewYear(yr);
                        setPickerView('months');
                      }}
                      className={`min-h-[42px] flex-1 items-center justify-center rounded-xl border ${
                        selected
                          ? 'border-primary bg-primary'
                          : 'border-border bg-surface-muted'
                      }`}
                    >
                      <Text
                        className={`text-sm font-bold ${
                          selected ? 'text-white' : 'text-ink'
                        }`}
                      >
                        {yr}
                      </Text>
                    </Pressable>
                  );
                }}
              />
            </View>
          ) : pickerView === 'months' ? (
            <View className="flex-row flex-wrap gap-2">
              {SHORT_MONTHS.map((mLabel, mIdx) => {
                const selected = mIdx === viewMonth;
                return (
                  <Pressable
                    key={mLabel}
                    onPress={() => {
                      setViewMonth(mIdx);
                      setPickerView('days');
                    }}
                    style={{ width: '31.5%' }}
                    className={`min-h-[46px] items-center justify-center rounded-xl border ${
                      selected ? 'border-primary bg-primary' : 'border-border bg-surface-muted'
                    }`}
                  >
                    <Text
                      className={`text-sm font-bold ${selected ? 'text-white' : 'text-ink'}`}
                    >
                      {mLabel}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View className="gap-1.5">
              {/* Weekday headers */}
              <View className="flex-row">
                {WEEKDAYS.map((wd) => (
                  <View key={wd} className="flex-1 items-center py-1">
                    <Text className="text-xs font-bold uppercase text-ink-subtle">{wd}</Text>
                  </View>
                ))}
              </View>

              {/* Calendar grid */}
              {weeks.map((week, rowIdx) => (
                <View key={`week-${rowIdx}`} className="flex-row gap-1">
                  {week.map((cell) => {
                    if (!cell.day || !cell.iso) {
                      return <View key={cell.key} className="min-h-[40px] flex-1" />;
                    }
                    const isSelected = value === cell.iso;
                    const isToday = today.iso === cell.iso;
                    const cellDisabled = isIsoDisabled(cell.iso);

                    return (
                      <Pressable
                        key={cell.key}
                        disabled={cellDisabled}
                        onPress={() => {
                          onChange(cell.iso!);
                          setOpen(false);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={formatSlotDate(cell.iso)}
                        accessibilityState={{ selected: isSelected, disabled: cellDisabled }}
                        className={`min-h-[40px] flex-1 items-center justify-center rounded-xl border ${
                          isSelected
                            ? 'border-primary bg-primary'
                            : isToday
                              ? 'border-primary bg-primary-50'
                              : 'border-transparent bg-surface-muted'
                        } ${cellDisabled ? 'opacity-35' : ''}`}
                      >
                        <Text
                          className={`text-sm font-bold ${
                            isSelected
                              ? 'text-white'
                              : isToday
                                ? 'text-primary'
                                : 'text-ink'
                          }`}
                        >
                          {cell.day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          )}

          {/* Footer actions */}
          <View className="flex-row flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <View className="flex-row items-center gap-2">
              <Button
                label="Today"
                variant="outline"
                size="sm"
                disabled={isIsoDisabled(today.iso)}
                onPress={() => {
                  onChange(today.iso);
                  setOpen(false);
                }}
              />
              {value ? (
                <Button
                  label="Clear"
                  variant="ghost"
                  size="sm"
                  onPress={() => {
                    onChange('');
                    setOpen(false);
                  }}
                />
              ) : null}
            </View>
            <Button label="Close" variant="primary" size="sm" onPress={() => setOpen(false)} />
          </View>
        </View>
      </GlassModal>
    </View>
  );
}
