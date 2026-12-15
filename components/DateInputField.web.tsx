import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useState, type CSSProperties } from 'react';
import { Pressable, Text, View } from 'react-native';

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

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Web-native HTML5 `<input type="date">` styled to match DocuDash's TextField
 * and adaptive light/dark theme.
 */
export function DateInputField({
  label,
  value,
  onChange,
  helperText,
  error = null,
  disabled = false,
  required = false,
  minDate,
  maxDate,
}: DateInputFieldProps) {
  const { colors, isDark } = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  const borderClass = error
    ? 'border-red-600 dark:border-red-500'
    : isFocused
      ? 'border-primary'
      : 'border-border-strong';

  const inputBg = !disabled
    ? isDark
      ? 'rgba(15, 23, 42, 0.48)'
      : 'rgba(255, 255, 255, 0.68)'
    : isDark
      ? 'rgba(15, 23, 42, 0.28)'
      : 'rgba(241, 245, 249, 0.65)';

  const webInputStyle: CSSProperties = {
    flex: 1,
    width: '100%',
    minHeight: 44,
    backgroundColor: 'transparent',
    border: 'none',
    outline: 'none',
    fontSize: 16,
    fontFamily: 'inherit',
    color: value ? colors.ink : colors.inkSubtle,
    colorScheme: isDark ? 'dark' : 'light',
    cursor: disabled ? 'not-allowed' : 'pointer',
  };

  const formattedDisplay = ISO_DATE_RE.test(value) ? formatSlotDate(value) : null;

  return (
    <View className="gap-1.5">
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-semibold text-ink">
          {label}
          {required ? <Text className="text-red-600 dark:text-red-400"> *</Text> : null}
        </Text>
      </View>

      <View
        style={{ backgroundColor: inputBg }}
        className={`flex-row items-center rounded-xl border px-3.5 ${borderClass} ${
          disabled ? 'opacity-65' : ''
        }`}
      >
        <MaterialIcons
          name="calendar-today"
          size={18}
          color={colors.primary}
          style={{ marginRight: 10 }}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />

        <input
          type="date"
          value={value}
          min={minDate}
          max={maxDate}
          disabled={disabled}
          aria-label={label}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onChange={(e) => onChange(e.target.value)}
          style={webInputStyle}
        />

        {value && !disabled ? (
          <Pressable
            onPress={() => onChange('')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            className="ml-2 p-1"
          >
            <MaterialIcons name="close" size={18} color={colors.inkSubtle} />
          </Pressable>
        ) : null}
      </View>

      {error ? (
        <Text className="text-xs font-medium text-red-700 dark:text-red-400">{error}</Text>
      ) : helperText || formattedDisplay ? (
        <Text className="text-xs text-ink-subtle">
          {formattedDisplay && helperText
            ? `${formattedDisplay} · ${helperText}`
            : formattedDisplay || helperText}
        </Text>
      ) : null}
    </View>
  );
}
