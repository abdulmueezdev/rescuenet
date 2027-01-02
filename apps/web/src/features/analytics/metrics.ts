import type { AnalyticsData } from '../../lib/api'

export interface MetricDisplay {
  value: string
  detail: string
}

export function formatDeliveryAttemptsMetric(
  attempts: AnalyticsData['delivery_attempts'],
): MetricDisplay {
  // Check denominator first so zero-attempt cohorts never display 100% or 0%.
  if (
    attempts.denominator <= 0 ||
    attempts.success_rate === null ||
    Number.isNaN(attempts.success_rate)
  ) {
    return {
      value: '—',
      detail: 'No attempts yet',
    }
  }
  return {
    value: `${Math.round(attempts.success_rate * 1000) / 10}%`,
    detail: `${attempts.succeeded} delivered / ${attempts.denominator} attempts (${attempts.failed} failed)`,
  }
}

export function formatResponseTimeMetric(
  responseTime: AnalyticsData['response_time'],
  totalIncidents: number,
): MetricDisplay {
  if (responseTime.average_sim_s !== null && responseTime.included_count > 0) {
    return {
      value: `${responseTime.average_sim_s}s`,
      detail: `Included: ${responseTime.included_count} · Excluded unresponded: ${responseTime.excluded_unresponded_count}`,
    }
  }
  if (totalIncidents === 0) {
    return {
      value: 'Unavailable',
      detail: 'No incidents in this cohort yet.',
    }
  }
  return {
    value: 'Unavailable',
    detail: `Starts once units are marked responding (${responseTime.excluded_unresponded_count} not responding yet).`,
  }
}

export function formatNotificationsMetric(
  notifications: AnalyticsData['notifications'],
): { value: number; detail: string } {
  if (notifications.total === 0) {
    return { value: 0, detail: 'No notifications yet' }
  }
  const replied = notifications.replied_count ?? notifications.by_status.acknowledged
  const awaitingReply = notifications.awaiting_reply_count ?? notifications.by_status.delivered
  const deliveredTotal = notifications.delivered_total ?? replied + awaitingReply
  return {
    value: notifications.total,
    detail: `Replies received: ${replied} · Messages delivered: ${deliveredTotal} (${awaitingReply} awaiting reply) · Pending: ${notifications.by_status.pending} · Unreachable: ${notifications.by_status.unreachable} · Blocked: ${notifications.by_status.blocked}`,
  }
}
