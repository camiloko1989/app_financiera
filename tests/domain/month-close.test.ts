import { addDays, isCloseDue, isLargeChange, monthName, nextCloseDue, reminderDates } from '@/domain/month-close';

describe('próximo cierre', () => {
  test.each([
    ['2026-11-30', 8, '2026-12-08'], // snapshot del onboarding → primer cierre real el día 8
    ['2026-12-01', 8, '2026-12-08'], // justo 7 días
    ['2026-12-05', 8, '2027-01-08'], // cierre adelantado: cuenta para diciembre
    ['2026-12-08', 8, '2027-01-08'],
    ['2026-12-10', 8, '2027-01-08'], // cierre atrasado
    ['2026-12-25', 8, '2027-01-08'],
    ['2026-12-28', 28, '2027-01-28'],
  ])('último snapshot %s, día %i → %s', (last, day, expected) => {
    expect(nextCloseDue(last, day)).toBe(expected);
  });

  test('isCloseDue desde el día del cierre', () => {
    expect(isCloseDue('2026-12-08', 8, '2027-01-07')).toBe(false);
    expect(isCloseDue('2026-12-08', 8, '2027-01-08')).toBe(true);
    expect(isCloseDue('2026-12-08', 8, '2027-01-20')).toBe(true);
  });
});

describe('recordatorios (RF-5.1)', () => {
  test('antes del día: el día y los reintentos', () => {
    expect(reminderDates('2026-12-08', 8, 2, '2026-12-20')).toEqual(['2027-01-08', '2027-01-10', '2027-01-12']);
  });

  test('el mismo día del cierre se incluye', () => {
    expect(reminderDates('2026-12-08', 8, 2, '2027-01-08')).toEqual(['2027-01-08', '2027-01-10', '2027-01-12']);
  });

  test('atrasado: sigue con los reintentos que no han pasado', () => {
    expect(reminderDates('2026-12-08', 8, 2, '2027-01-09')).toEqual(['2027-01-10', '2027-01-12', '2027-01-14']);
    expect(reminderDates('2026-12-08', 8, 3, '2027-01-11')).toEqual(['2027-01-11', '2027-01-14', '2027-01-17']);
  });

  test('addDays cruza meses y años', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
  });
});

describe('validaciones del cierre', () => {
  test('cambio de más de ±50% pide confirmar', () => {
    expect(isLargeChange(1_000_000, 1_500_000)).toBe(false);
    expect(isLargeChange(1_000_000, 1_500_001)).toBe(true);
    expect(isLargeChange(1_000_000, 400_000)).toBe(true);
    expect(isLargeChange(0, 5_000_000)).toBe(false);
  });

  test('nombre del mes', () => {
    expect(monthName('2026-12-08')).toBe('diciembre');
  });
});
