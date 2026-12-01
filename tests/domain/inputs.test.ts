import { formatDateInput, parseDateInput } from '@/domain/dates';
import { formatMoneyInput, parseDecimalInput, parseMoneyInput } from '@/domain/money';

describe('parseMoneyInput', () => {
  test.each([
    ['3.000.000', 'COP', 3_000_000],
    ['3000000', 'COP', 3_000_000],
    ['$ 28.669.300', 'COP', 28_669_300],
    ['11.259', 'USD', 1_125_900],
    ['1.234,56', 'USD', 123_456],
    ['0,5', 'USD', 50],
    ['-200.000', 'COP', -200_000],
  ] as const)('%s en %s → %d', (text, currency, expected) => {
    expect(parseMoneyInput(text, currency)).toBe(expected);
  });

  test.each(['', 'abc', '1,2,3', '.'])('%p no es válido', (text) => {
    expect(parseMoneyInput(text, 'COP')).toBeNull();
  });

  test('ida y vuelta', () => {
    expect(formatMoneyInput(3_000_000, 'COP')).toBe('3.000.000');
    expect(formatMoneyInput(123_456, 'USD')).toBe('1.234,56');
    expect(formatMoneyInput(1_125_900, 'USD')).toBe('11.259');
    expect(parseMoneyInput(formatMoneyInput(123_456, 'USD'), 'USD')).toBe(123_456);
  });
});

test('parseDecimalInput acepta coma o punto', () => {
  expect(parseDecimalInput('2,1')).toBe(2.1);
  expect(parseDecimalInput('2.12')).toBe(2.12);
  expect(parseDecimalInput('x')).toBeNull();
});

describe('fechas de formulario', () => {
  test('DD/MM/AAAA ↔ ISO', () => {
    expect(parseDateInput('8/10/2027')).toBe('2027-10-08');
    expect(formatDateInput('2027-10-08')).toBe('08/10/2027');
  });
  test.each(['31/02/2027', '2027-10-08', '00/01/2027'])('%p no es válida', (t) => {
    expect(parseDateInput(t)).toBeNull();
  });
});
