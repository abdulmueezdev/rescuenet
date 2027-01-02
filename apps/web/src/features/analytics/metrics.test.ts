import { describe, expect, it } from 'vitest'
import {
  formatDeliveryAttemptsMetric,
  formatNotificationsMetric,
  formatResponseTimeMetric,
} from './metrics'

describe('analytics metric formatters', () => {
  it('renders em dash and No attempts yet for zero attempts even if rate were mistakenly set', () => {
    expect(
      formatDeliveryAttemptsMetric({
        total: 0,
        succeeded: 0,
        failed: 0,
        unreachable: 0,
        blocked: 0,
        denominator: 0,
        success_rate: null,
        failure_rate: null,
        unit: 'attempts',
      }),
    ).toEqual({ value: '—', detail: 'No attempts yet' })

    expect(
      formatDeliveryAttemptsMetric({
        total: 0,
        succeeded: 0,
        failed: 0,
        unreachable: 0,
        blocked: 0,
        denominator: 0,
        success_rate: 1,
        failure_rate: 0,
        unit: 'attempts',
      }),
    ).toEqual({ value: '—', detail: 'No attempts yet' })
  })

  it('formats partial, zero, and full delivery attempt rates clearly', () => {
    expect(
      formatDeliveryAttemptsMetric({
        total: 4,
        succeeded: 4,
        failed: 0,
        unreachable: 0,
        blocked: 0,
        denominator: 4,
        success_rate: 1,
        failure_rate: 0,
        unit: 'attempts',
      }),
    ).toEqual({ value: '100%', detail: '4 delivered / 4 attempts (0 failed)' })

    expect(
      formatDeliveryAttemptsMetric({
        total: 4,
        succeeded: 3,
        failed: 1,
        unreachable: 1,
        blocked: 0,
        denominator: 4,
        success_rate: 0.75,
        failure_rate: 0.25,
        unit: 'attempts',
      }),
    ).toEqual({ value: '75%', detail: '3 delivered / 4 attempts (1 failed)' })

    expect(
      formatDeliveryAttemptsMetric({
        total: 2,
        succeeded: 0,
        failed: 2,
        unreachable: 2,
        blocked: 0,
        denominator: 2,
        success_rate: 0,
        failure_rate: 1,
        unit: 'attempts',
      }),
    ).toEqual({ value: '0%', detail: '0 delivered / 2 attempts (2 failed)' })
  })

  it('explains why average simulated response is Unavailable for empty and unresponded cohorts', () => {
    expect(
      formatResponseTimeMetric(
        {
          average_sim_s: null,
          included_count: 0,
          excluded_unresponded_count: 0,
          denominator: 0,
          unit: 'simulated_seconds',
        },
        0,
      ),
    ).toEqual({
      value: 'Unavailable',
      detail: 'No incidents in this cohort yet.',
    })

    expect(
      formatResponseTimeMetric(
        {
          average_sim_s: null,
          included_count: 0,
          excluded_unresponded_count: 2,
          denominator: 0,
          unit: 'simulated_seconds',
        },
        2,
      ),
    ).toEqual({
      value: 'Unavailable',
      detail: 'Starts once units are marked responding (2 not responding yet).',
    })

    expect(
      formatResponseTimeMetric(
        {
          average_sim_s: 15,
          included_count: 1,
          excluded_unresponded_count: 1,
          denominator: 1,
          unit: 'simulated_seconds',
        },
        2,
      ),
    ).toEqual({
      value: '15s',
      detail: 'Included: 1 · Excluded unresponded: 1',
    })
  })

  it('reconciles acknowledged notifications with total delivered count (S6.4)', () => {
    expect(
      formatNotificationsMetric({
        total: 4,
        delivered_total: 4,
        awaiting_reply_count: 0,
        replied_count: 4,
        by_status: {
          pending: 0,
          delivered: 0,
          acknowledged: 4,
          unreachable: 0,
          blocked: 0,
        },
      }),
    ).toEqual({
      value: 4,
      detail:
        'Replies received: 4 · Messages delivered: 4 (0 awaiting reply) · Pending: 0 · Unreachable: 0 · Blocked: 0',
    })

    expect(
      formatNotificationsMetric({
        total: 0,
        delivered_total: 0,
        awaiting_reply_count: 0,
        replied_count: 0,
        by_status: {
          pending: 0,
          delivered: 0,
          acknowledged: 0,
          unreachable: 0,
          blocked: 0,
        },
      }),
    ).toEqual({ value: 0, detail: 'No notifications yet' })
  })
})
