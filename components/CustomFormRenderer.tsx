import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { DateInputField } from '@/components/DateInputField';
import { getNestedGlassTileStyle } from '@/components/GlassSurface';
import { SelectField } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { sanitizePhoneInput } from '@/constants/phone';
import { useTheme } from '@/contexts/ThemeContext';
import {
  getEffectiveCustomFormAnswers,
  getResidentProfileFieldMeta,
  type CustomFormAnswersMap,
  type CustomFormAnswerValue,
  type ResidentAutoFillValues,
} from '@/services/customFormService';
import type { CustomFormField } from '@/types/database';

const DEFAULT_AUTOFILLED_HELP_TEXTS = new Set([
  'Automatically fetched from your DocuDash resident profile.',
  'Pre-filled from your resident profile. You may update this if needed.',
]);

type RenderBlock =
  | { kind: 'autofill_group'; key: string; fields: CustomFormField[] }
  | { kind: 'field'; field: CustomFormField };

function buildRenderBlocks(
  fields: CustomFormField[],
  residentInfo: ResidentAutoFillValues | null
): RenderBlock[] {
  const blocks: RenderBlock[] = [];
  let currentGroup: CustomFormField[] = [];

  function flushGroup() {
    if (currentGroup.length > 0) {
      const first = currentGroup[0]!;
      blocks.push({
        kind: 'autofill_group',
        key: `autofill-${first.id}`,
        fields: currentGroup,
      });
      currentGroup = [];
    }
  }

  for (const field of fields) {
    const isAutoFillField = field.type === 'resident_info' || Boolean(field.autoFillSource);
    const sourceKey = field.autoFillSource ?? 'full_name';
    const fetchedValue = isAutoFillField ? (residentInfo?.[sourceKey] ?? '').trim() : '';

    if (isAutoFillField && fetchedValue.length > 0) {
      currentGroup.push(field);
    } else {
      flushGroup();
      blocks.push({ kind: 'field', field });
    }
  }

  flushGroup();
  return blocks;
}

function AutoFillSummaryCard({
  fields,
  effectiveAnswers,
  residentInfo,
  onChangeAnswer,
  disabled,
  isPreview,
}: {
  fields: CustomFormField[];
  effectiveAnswers: CustomFormAnswersMap;
  residentInfo: ResidentAutoFillValues | null;
  onChangeAnswer: (fieldId: string, value: CustomFormAnswerValue) => void;
  disabled: boolean;
  isPreview: boolean;
}) {
  const { colors, isDark } = useTheme();
  const [editingIds, setEditingIds] = useState<Record<string, boolean>>({});
  const allLocked = fields.every((f) => Boolean(f.autoFillReadOnly));

  return (
    <View
      style={getNestedGlassTileStyle(isDark, true)}
      className="gap-3.5 rounded-2xl border-2 p-4"
    >
      {/* Header matching Document Preview Card */}
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 flex-row items-start gap-3">
          <View className="mt-0.5 h-10 w-10 items-center justify-center rounded-xl bg-primary-50">
            <MaterialIcons name="person" size={22} color={colors.primary} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text className="text-[11px] font-bold uppercase tracking-wider text-primary">
              Auto-Filled Resident Details
            </Text>
            <Text className="text-lg font-extrabold leading-6 text-ink">
              Resident Information
            </Text>
          </View>
        </View>

        <View className="flex-row items-center gap-1 rounded-full border border-primary-200 bg-primary-50 px-3 py-1">
          <MaterialIcons
            name={allLocked ? 'lock' : 'verified-user'}
            size={13}
            color={colors.primary}
          />
          <Text className="text-xs font-extrabold text-primary">
            {isPreview ? 'Sample Preview' : allLocked ? 'Auto-Filled' : 'From Profile'}
          </Text>
        </View>
      </View>

      <Text className="text-sm leading-5 text-ink-muted">
        {allLocked
          ? 'Automatically fetched from your DocuDash resident profile.'
          : 'Automatically fetched from your DocuDash resident profile. Tap Edit on any editable item if you need to update it.'}
      </Text>

      <View className="gap-2.5 border-t border-border pt-3">
        <Text className="text-xs font-bold uppercase tracking-wider text-ink-subtle">
          Included Details:
        </Text>

        <View className="gap-2.5">
          {fields.map((field) => {
            const sourceKey = field.autoFillSource ?? 'full_name';
            const profileMeta = getResidentProfileFieldMeta(sourceKey);
            const fetchedValue = (residentInfo?.[sourceKey] ?? '').trim();
            const rawVal = effectiveAnswers[field.id];
            const currentValue = typeof rawVal === 'string' ? rawVal : '';
            const isEditingRow = Boolean(editingIds[field.id]) && !field.autoFillReadOnly;
            const isPhoneField = field.type === 'phone' || sourceKey === 'contact_number';
            const isMultilineField = field.type === 'long_text' || sourceKey === 'address';
            const isEmailField = sourceKey === 'email';
            const trimmedHelp = field.helpText?.trim() ?? '';
            const showCustomHelp =
              trimmedHelp.length > 0 && !DEFAULT_AUTOFILLED_HELP_TEXTS.has(trimmedHelp);

            return (
              <View key={field.id} className="flex-row items-start gap-2.5">
                <MaterialIcons
                  name={profileMeta?.icon ?? 'person'}
                  size={16}
                  color={colors.primary}
                  style={{ marginTop: 2 }}
                />
                <View className="flex-1 gap-1">
                  <View className="flex-row flex-wrap items-center justify-between gap-2">
                    <Text className="text-xs font-bold text-ink-muted">
                      {field.label}
                      {field.required ? (
                        <Text className="text-red-600 dark:text-red-400"> *</Text>
                      ) : null}
                    </Text>

                    <View className="flex-row items-center gap-2">
                      {field.autoFillReadOnly ? (
                        <MaterialIcons name="lock" size={13} color={colors.inkSubtle} />
                      ) : !disabled ? (
                        <>
                          {fetchedValue.length > 0 && currentValue !== fetchedValue ? (
                            <Pressable
                              onPress={() => onChangeAnswer(field.id, fetchedValue)}
                              hitSlop={6}
                              accessibilityRole="button"
                              accessibilityLabel={`Reset ${field.label} to profile`}
                              className="flex-row items-center gap-0.5"
                            >
                              <MaterialIcons name="refresh" size={13} color={colors.primary} />
                              <Text className="text-xs font-bold text-primary">Reset</Text>
                            </Pressable>
                          ) : null}
                          <Pressable
                            onPress={() =>
                              setEditingIds((prev) => ({
                                ...prev,
                                [field.id]: !isEditingRow,
                              }))
                            }
                            hitSlop={6}
                            accessibilityRole="button"
                            accessibilityLabel={`${isEditingRow ? 'Finish editing' : 'Edit'} ${field.label}`}
                            className="flex-row items-center gap-0.5"
                          >
                            <MaterialIcons
                              name={isEditingRow ? 'check' : 'edit'}
                              size={13}
                              color={colors.primary}
                            />
                            <Text className="text-xs font-bold text-primary">
                              {isEditingRow ? 'Done' : 'Edit'}
                            </Text>
                          </Pressable>
                        </>
                      ) : null}
                    </View>
                  </View>

                  {isEditingRow ? (
                    <TextField
                      label={field.label}
                      helperText={
                        showCustomHelp
                          ? trimmedHelp
                          : isPhoneField
                            ? 'Digits and optional leading + only (e.g. 09178246109)'
                            : undefined
                      }
                      placeholder={
                        field.placeholder || profileMeta?.sampleValue || 'Type your answer here'
                      }
                      value={currentValue}
                      onChangeText={(text) =>
                        onChangeAnswer(field.id, isPhoneField ? sanitizePhoneInput(text) : text)
                      }
                      keyboardType={
                        isPhoneField ? 'phone-pad' : isEmailField ? 'email-address' : 'default'
                      }
                      autoCapitalize={isEmailField ? 'none' : undefined}
                      multiline={isMultilineField}
                      numberOfLines={isMultilineField ? 3 : 1}
                      maxLength={isPhoneField ? 13 : isMultilineField ? 500 : 240}
                      editable={!disabled}
                      required={field.required}
                    />
                  ) : (
                    <>
                      <Text className="text-sm font-bold leading-5 text-ink">
                        {currentValue || 'Not provided'}
                      </Text>
                      {showCustomHelp ? (
                        <Text className="text-xs leading-4 text-ink-muted">{trimmedHelp}</Text>
                      ) : null}
                    </>
                  )}
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

interface CustomFormRendererProps {
  fields: CustomFormField[];
  answers: CustomFormAnswersMap;
  onChangeAnswer: (fieldId: string, value: CustomFormAnswerValue) => void;
  disabled?: boolean;
  residentInfo?: ResidentAutoFillValues | null;
  isPreview?: boolean;
}

function FieldLabelHeader({
  label,
  helpText,
  required,
}: {
  label: string;
  helpText?: string;
  required: boolean;
}) {
  return (
    <View className="gap-0.5">
      <Text className="text-base font-bold text-ink">
        {label}
        {required ? <Text className="text-red-600 dark:text-red-400"> *</Text> : null}
      </Text>
      {helpText ? <Text className="text-sm leading-5 text-ink-muted">{helpText}</Text> : null}
    </View>
  );
}

/**
 * Elderly-friendly, high-contrast renderer for barangay-exclusive custom forms.
 * Used in both the Resident Request Wizard and the Barangay Admin Form Builder Live Preview.
 */
export function CustomFormRenderer({
  fields,
  answers,
  onChangeAnswer,
  disabled = false,
  residentInfo = null,
  isPreview = false,
}: CustomFormRendererProps) {
  const { colors, isDark } = useTheme();
  const effectiveAnswers = getEffectiveCustomFormAnswers(fields, answers, residentInfo);
  const blocks = buildRenderBlocks(fields, residentInfo);

  if (fields.length === 0) {
    return (
      <View className="rounded-2xl border border-dashed border-border-strong bg-surface-muted p-6">
        <Text className="text-center text-sm font-medium text-ink-muted">
          No questions have been added to this form yet.
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-5">
      {blocks.map((block) => {
        if (block.kind === 'autofill_group') {
          return (
            <AutoFillSummaryCard
              key={block.key}
              fields={block.fields}
              effectiveAnswers={effectiveAnswers}
              residentInfo={residentInfo}
              onChangeAnswer={onChangeAnswer}
              disabled={disabled}
              isPreview={isPreview}
            />
          );
        }

        const field = block.field;
        const rawValue = effectiveAnswers[field.id];

        if (field.type === 'section_header') {
          return (
            <View
              key={field.id}
              className="gap-1 rounded-2xl border border-primary-200 bg-primary-50/70 px-4 py-3.5 dark:border-primary-800 dark:bg-primary-950/30"
            >
              <Text className="text-base font-extrabold text-primary">{field.label}</Text>
              {field.helpText ? (
                <Text className="text-sm leading-5 text-ink-muted">{field.helpText}</Text>
              ) : null}
            </View>
          );
        }

        // Auto-fetched Resident Profile Info (dedicated `resident_info` OR auto-fill enabled text/phone field)
        if (field.type === 'resident_info' || field.autoFillSource) {
          const sourceKey = field.autoFillSource ?? 'full_name';
          const profileMeta = getResidentProfileFieldMeta(sourceKey);
          const fetchedValue = (residentInfo?.[sourceKey] ?? '').trim();
          const currentValue = typeof rawValue === 'string' ? rawValue : '';
          const isLocked = Boolean(field.autoFillReadOnly && fetchedValue.length > 0);
          const isPhoneField = field.type === 'phone' || sourceKey === 'contact_number';
          const isMultilineField = field.type === 'long_text' || sourceKey === 'address';
          const isEmailField = sourceKey === 'email';

          if (isLocked) {
            return (
              <View key={field.id} className="gap-2">
                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  <Text className="text-base font-bold text-ink">
                    {field.label}
                    {field.required ? <Text className="text-red-600 dark:text-red-400"> *</Text> : null}
                  </Text>
                  <View className="flex-row items-center gap-1 rounded-full border border-primary-200 bg-primary-50 px-2.5 py-0.5">
                    <MaterialIcons name="lock" size={12} color={colors.primary} />
                    <Text className="text-[11px] font-bold text-primary">
                      {isPreview ? 'Auto-Filled (Sample Preview)' : 'Auto-Filled from Profile'}
                    </Text>
                  </View>
                </View>

                {field.helpText ? (
                  <Text className="text-sm leading-5 text-ink-muted">{field.helpText}</Text>
                ) : null}

                <View
                  className="flex-row items-center gap-3 rounded-2xl border-2 px-4 py-3.5"
                  style={{
                    borderColor: colors.primary + '44',
                    backgroundColor: isDark
                      ? 'rgba(59, 106, 230, 0.12)'
                      : 'rgba(238, 242, 255, 0.72)',
                  }}
                >
                  <View className="h-9 w-9 items-center justify-center rounded-xl bg-primary-50">
                    <MaterialIcons
                      name={profileMeta?.icon ?? 'person'}
                      size={20}
                      color={colors.primary}
                    />
                  </View>
                  <Text className="flex-1 text-base font-bold leading-6 text-ink">
                    {fetchedValue}
                  </Text>
                </View>
              </View>
            );
          }

          return (
            <View key={field.id} className="gap-1.5">
              <View className="flex-row flex-wrap items-center justify-between gap-2">
                <View className="flex-row items-center gap-1 rounded-full border border-primary-200 bg-primary-50 px-2.5 py-0.5">
                  <MaterialIcons
                    name={fetchedValue.length > 0 ? 'person' : 'info-outline'}
                    size={12}
                    color={colors.primary}
                  />
                  <Text className="text-[11px] font-bold text-primary">
                    {fetchedValue.length > 0
                      ? isPreview
                        ? 'Pre-Filled from Profile (Sample · Editable)'
                        : 'Pre-Filled from Your Profile (Editable)'
                      : 'Not saved on profile yet — please enter below'}
                  </Text>
                </View>

                {fetchedValue.length > 0 && currentValue !== fetchedValue && !disabled ? (
                  <Pressable
                    onPress={() => onChangeAnswer(field.id, fetchedValue)}
                    hitSlop={6}
                    accessibilityRole="button"
                    className="flex-row items-center gap-1"
                  >
                    <MaterialIcons name="refresh" size={13} color={colors.primary} />
                    <Text className="text-xs font-bold text-primary">Reset to Profile</Text>
                  </Pressable>
                ) : null}
              </View>

              <TextField
                label={field.label}
                helperText={
                  field.helpText ||
                  (isPhoneField
                    ? 'Digits and optional leading + only (e.g. 09178246109)'
                    : undefined)
                }
                placeholder={field.placeholder || profileMeta?.sampleValue || 'Type your answer here'}
                value={currentValue}
                onChangeText={(text) =>
                  onChangeAnswer(field.id, isPhoneField ? sanitizePhoneInput(text) : text)
                }
                keyboardType={
                  isPhoneField ? 'phone-pad' : isEmailField ? 'email-address' : 'default'
                }
                autoCapitalize={isEmailField ? 'none' : undefined}
                multiline={isMultilineField}
                numberOfLines={isMultilineField ? 3 : 1}
                maxLength={isPhoneField ? 13 : isMultilineField ? 500 : 240}
                editable={!disabled}
                required={field.required}
              />
            </View>
          );
        }

        if (field.type === 'short_text') {
          return (
            <TextField
              key={field.id}
              label={field.label}
              helperText={field.helpText || undefined}
              placeholder={field.placeholder || 'Type your answer here'}
              value={typeof rawValue === 'string' ? rawValue : ''}
              onChangeText={(text) => onChangeAnswer(field.id, text)}
              maxLength={240}
              editable={!disabled}
              required={field.required}
            />
          );
        }

        if (field.type === 'long_text') {
          return (
            <TextField
              key={field.id}
              label={field.label}
              helperText={field.helpText || undefined}
              placeholder={field.placeholder || 'Write your detailed answer here'}
              value={typeof rawValue === 'string' ? rawValue : ''}
              onChangeText={(text) => onChangeAnswer(field.id, text)}
              multiline
              numberOfLines={4}
              maxLength={1000}
              editable={!disabled}
              required={field.required}
            />
          );
        }

        if (field.type === 'number') {
          return (
            <TextField
              key={field.id}
              label={field.label}
              helperText={field.helpText || 'Enter numbers only'}
              placeholder={field.placeholder || '0'}
              value={typeof rawValue === 'string' ? rawValue : ''}
              onChangeText={(text) =>
                onChangeAnswer(field.id, text.replace(/[^0-9.-]/g, ''))
              }
              keyboardType="numeric"
              maxLength={32}
              editable={!disabled}
              required={field.required}
            />
          );
        }

        if (field.type === 'date') {
          return (
            <DateInputField
              key={field.id}
              label={field.label}
              value={typeof rawValue === 'string' ? rawValue : ''}
              onChange={(next) => onChangeAnswer(field.id, next)}
              placeholder={field.placeholder || 'Select a date'}
              helperText={field.helpText || undefined}
              disabled={disabled}
              required={field.required}
            />
          );
        }

        if (field.type === 'phone') {
          return (
            <TextField
              key={field.id}
              label={field.label}
              helperText={
                field.helpText || 'Digits and optional leading + only (e.g. 09178246109)'
              }
              placeholder={field.placeholder || '09178246109'}
              value={typeof rawValue === 'string' ? rawValue : ''}
              onChangeText={(text) => onChangeAnswer(field.id, sanitizePhoneInput(text))}
              keyboardType="phone-pad"
              maxLength={13}
              editable={!disabled}
              required={field.required}
            />
          );
        }

        if (field.type === 'yes_no') {
          const isYes = rawValue === true;
          const isNo = rawValue === false;
          return (
            <View key={field.id} className="gap-2.5">
              <FieldLabelHeader
                label={field.label}
                helpText={field.helpText}
                required={field.required}
              />
              <View className="flex-row gap-3">
                <Pressable
                  disabled={disabled}
                  onPress={() => onChangeAnswer(field.id, true)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isYes, disabled }}
                  style={getNestedGlassTileStyle(isDark, isYes)}
                  className="min-h-[56px] flex-1 flex-row items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3"
                >
                  <MaterialIcons
                    name={isYes ? 'check-circle' : 'radio-button-unchecked'}
                    size={22}
                    color={isYes ? colors.primary : colors.inkSubtle}
                  />
                  <Text
                    className={`text-base font-extrabold ${
                      isYes ? 'text-primary' : 'text-ink'
                    }`}
                  >
                    Yes
                  </Text>
                </Pressable>

                <Pressable
                  disabled={disabled}
                  onPress={() => onChangeAnswer(field.id, false)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isNo, disabled }}
                  style={getNestedGlassTileStyle(isDark, isNo)}
                  className="min-h-[56px] flex-1 flex-row items-center justify-center gap-2 rounded-2xl border-2 px-4 py-3"
                >
                  <MaterialIcons
                    name={isNo ? 'cancel' : 'radio-button-unchecked'}
                    size={22}
                    color={isNo ? colors.primary : colors.inkSubtle}
                  />
                  <Text
                    className={`text-base font-extrabold ${
                      isNo ? 'text-primary' : 'text-ink'
                    }`}
                  >
                    No
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        }

        if (field.type === 'single_choice') {
          const selectedOption = typeof rawValue === 'string' ? rawValue : '';
          const options = field.options ?? [];
          return (
            <View key={field.id} className="gap-2.5">
              <FieldLabelHeader
                label={field.label}
                helpText={field.helpText}
                required={field.required}
              />
              <View className="gap-2.5">
                {options.map((opt) => {
                  const selected = selectedOption === opt;
                  return (
                    <Pressable
                      key={opt}
                      disabled={disabled}
                      onPress={() => onChangeAnswer(field.id, opt)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected, disabled }}
                      style={getNestedGlassTileStyle(isDark, selected)}
                      className="min-h-[52px] flex-row items-center gap-3 rounded-2xl border-2 px-4 py-3"
                    >
                      <MaterialIcons
                        name={selected ? 'radio-button-checked' : 'radio-button-unchecked'}
                        size={24}
                        color={selected ? colors.primary : colors.inkSubtle}
                      />
                      <Text
                        className={`flex-1 text-base font-semibold ${
                          selected ? 'text-primary' : 'text-ink'
                        }`}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        }

        if (field.type === 'multi_choice') {
          const selectedList = Array.isArray(rawValue) ? rawValue : [];
          const options = field.options ?? [];
          return (
            <View key={field.id} className="gap-2.5">
              <FieldLabelHeader
                label={field.label}
                helpText={field.helpText || 'You may tap more than one box.'}
                required={field.required}
              />
              <View className="gap-2.5">
                {options.map((opt) => {
                  const checked = selectedList.includes(opt);
                  return (
                    <Pressable
                      key={opt}
                      disabled={disabled}
                      onPress={() => {
                        const next = checked
                          ? selectedList.filter((item) => item !== opt)
                          : [...selectedList, opt];
                        onChangeAnswer(field.id, next);
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked, disabled }}
                      style={getNestedGlassTileStyle(isDark, checked)}
                      className="min-h-[52px] flex-row items-center gap-3 rounded-2xl border-2 px-4 py-3"
                    >
                      <MaterialIcons
                        name={checked ? 'check-box' : 'check-box-outline-blank'}
                        size={24}
                        color={checked ? colors.primary : colors.inkSubtle}
                      />
                      <Text
                        className={`flex-1 text-base font-semibold ${
                          checked ? 'text-primary' : 'text-ink'
                        }`}
                      >
                        {opt}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        }

        if (field.type === 'dropdown') {
          const selectedOption = typeof rawValue === 'string' && rawValue ? rawValue : null;
          const options = (field.options ?? []).map((opt) => ({
            value: opt,
            label: opt,
          }));
          return (
            <View key={field.id} className="gap-1">
              <SelectField
                label={field.required ? `${field.label} *` : field.label}
                placeholder={field.placeholder || 'Tap to choose an option'}
                value={selectedOption}
                displayValue={selectedOption ?? undefined}
                options={options}
                disabled={disabled}
                searchPlaceholder="Search options..."
                emptyMessage="No matching options found."
                onSelect={(opt) => onChangeAnswer(field.id, opt.value)}
              />
              {field.helpText ? (
                <Text className="px-1 text-xs text-ink-muted">{field.helpText}</Text>
              ) : null}
            </View>
          );
        }

        return null;
      })}
    </View>
  );
}
