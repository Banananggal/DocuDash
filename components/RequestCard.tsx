import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Pressable, Text, View } from 'react-native';

import { GlassSurface } from '@/components/GlassSurface';
import {
  FadeSlideIn,
  getStaggerDelay,
  MOTION_DURATION,
  ScalePressable,
} from '@/components/MotionPrimitives';
import {
  formatDateTime,
  formatFee,
  formatSlotDate,
  formatTimeWindow,
  getPaymentStatusLabel,
} from '@/constants/format';
import { useTheme } from '@/contexts/ThemeContext';
import type { RequestWithDetails } from '@/types/database';

import { StatusBadge } from './StatusBadge';

export interface RequestCardProps {
  request: RequestWithDetails;
  onPress: () => void;
  onCancel?: () => void;
  index?: number;
}

export function RequestCard({ request, onPress, onCancel, index = 0 }: RequestCardProps) {
  const { colors, isDark } = useTheme();
  const documentName = request.document_type?.name ?? 'Barangay Document';
  const feeAmount = request.payment_amount || (request.document_type?.fee ?? 0);
  const feeLabel = formatFee(feeAmount);
  const paymentLabel =
    feeAmount > 0
      ? getPaymentStatusLabel(
          request.payment_status,
          request.payment_method,
          request.payment_timing
        )
      : 'Free';
  const slot = request.pickup_slot;
  const estPickupDate = request.estimated_pickup_date;
  const hasPickupSchedule = Boolean(slot || estPickupDate);
  const pickupSummary = slot
    ? `${formatSlotDate(slot.slot_date)} · ${formatTimeWindow(slot.time_window)}`
    : estPickupDate
      ? `Est. Pickup: ${formatSlotDate(estPickupDate)}`
      : 'Est. pickup date pending';
  const isReady = request.status === 'ready';
  const canCancel = Boolean(
    onCancel && request.status === 'pending' && request.payment_status !== 'verified'
  );

  const cardBody = (
    <View className={canCancel ? 'gap-3 px-4 pt-4 pb-3' : 'gap-3 p-4'}>
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <Text className="text-base font-bold text-ink">{documentName}</Text>
          <Text className="text-xs font-medium text-ink-subtle">
            {feeAmount > 0 ? `${feeLabel} · ${paymentLabel}` : feeLabel} · Submitted{' '}
            {formatDateTime(request.created_at)}
          </Text>
        </View>
        <StatusBadge status={request.status} />
      </View>

      <Text className="text-sm leading-5 text-ink-muted" numberOfLines={2}>
        {request.purpose}
      </Text>

      <View className="flex-row items-center justify-between border-t border-border pt-3">
        <View className="flex-1 flex-row items-center gap-1.5">
          <MaterialIcons
            name={hasPickupSchedule ? 'event-available' : 'schedule'}
            size={16}
            color={hasPickupSchedule ? colors.primary : colors.inkSubtle}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
          <Text className="flex-1 text-xs font-medium text-ink-muted" numberOfLines={1}>
            {pickupSummary}
          </Text>
        </View>

        {!canCancel ? (
          <View className="flex-row items-center gap-0.5">
            <Text className="text-xs font-semibold text-primary">
              {isReady ? 'View QR Pass' : 'Details'}
            </Text>
            <MaterialIcons name="chevron-right" size={18} color={colors.primary} />
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <FadeSlideIn delay={getStaggerDelay(index)} duration={MOTION_DURATION.enter}>
      <GlassSurface
        intensity={isReady ? 'regular' : 'subtle'}
        interactive
        borderRadius={18}
        tintColor={
          isReady
            ? isDark
              ? 'rgba(59, 106, 230, 0.16)'
              : 'rgba(238, 242, 255, 0.84)'
            : undefined
        }
        style={
          isReady
            ? {
                borderColor: isDark ? 'rgba(96, 165, 250, 0.4)' : 'rgba(1, 34, 127, 0.25)',
              }
            : undefined
        }
      >
        <ScalePressable
          onPress={onPress}
          pressedScale={0.985}
          accessibilityRole="button"
          accessibilityLabel={`Open ${documentName} request, status ${request.status}`}
        >
          {cardBody}
        </ScalePressable>

        {canCancel ? (
          <View className="flex-row items-center justify-between border-t border-border px-4 py-2.5">
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel={`Cancel ${documentName} request`}
              hitSlop={6}
              className="flex-row items-center gap-1.5 py-0.5"
            >
              <MaterialIcons name="cancel" size={15} color={colors.danger} />
              <Text className="text-xs font-bold text-red-700 dark:text-red-400">
                Cancel Request
              </Text>
            </Pressable>

            <Pressable
              onPress={onPress}
              accessibilityRole="button"
              accessibilityLabel={`View details for ${documentName}`}
              hitSlop={6}
              className="flex-row items-center gap-0.5 py-0.5"
            >
              <Text className="text-xs font-semibold text-primary">View Details</Text>
              <MaterialIcons name="chevron-right" size={18} color={colors.primary} />
            </Pressable>
          </View>
        ) : null}
      </GlassSurface>
    </FadeSlideIn>
  );
}
