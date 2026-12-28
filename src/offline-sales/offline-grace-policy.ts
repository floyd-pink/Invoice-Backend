import { PlanType } from 'src/plans/enum/plan-type.enum';

// These are business-wide monthly offline allowances in addition to the
// ordinary online invoice limit. Enterprise uses the Pro allowance until its
// own offline policy is configured.
export const OFFLINE_GRACE_LIMITS: Record<PlanType, number> = {
  [PlanType.FREE]: 10,
  [PlanType.PRO]: 25,
  [PlanType.ENTERPRISE]: 25,
};

const BUSINESS_TIME_ZONE = 'Asia/Kathmandu';

export function businessMonth(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  if (!year || !month) throw new Error('Unable to determine business month');
  return `${year}-${month}`;
}

export function businessDay(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  if (!year || !month || !day)
    throw new Error('Unable to determine business day');
  return `${year}-${month}-${day}`;
}
