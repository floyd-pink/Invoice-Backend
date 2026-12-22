import { BadRequestException } from '@nestjs/common';

export function toPaisa(amount: number | string, allowZero = false): number {
  const value = String(amount);
  if (!/^\d+(\.\d{1,2})?$/.test(value)) {
    throw new BadRequestException(
      'Invalid amount format. Amount must be a number with up to 2 decimal places.',
    );
  }
  const [whole, fraction = ''] = value.split('.');
  const paisa = Number(whole + fraction.padEnd(2, '0'));
  if (
    !Number.isSafeInteger(paisa) ||
    paisa < 0 ||
    (!allowZero && paisa === 0)
  ) {
    throw new BadRequestException(
      'Invalid amount. Amount must be a non-negative number and cannot be zero.',
    );
  }

  return paisa;
}
