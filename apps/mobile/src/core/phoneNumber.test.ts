import { isTestNumber, phoneFrom, readable } from './phoneNumber';

it('takes a number however it is written, but only with its country code', () => {
  for (const text of ['+1 212 555 0101', '+1 (212) 555-0101', '0012125550101']) {
    expect(phoneFrom(text)).toBe('+12125550101');
  }
  for (const text of ['', '+1', '212 555 0101', '+1 212 555 010', '+1 212 555 01011', '+0123456789', '+1 call me']) {
    expect(phoneFrom(text)).toBeNull();
  }
  expect(readable('+12125550101')).toBe('+1 212 555 0101');
});

it('knows the numbers that belong to nobody', () => {
  expect(isTestNumber('+12125550199')).toBe(true);
  expect(isTestNumber('+12125550200')).toBe(false);
});
