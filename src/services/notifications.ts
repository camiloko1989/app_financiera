// Recordatorio del cierre de mes con notificaciones locales (RF-5.1). En Expo Go funcionan
// las locales; las push no se usan. En web no hay notificaciones programadas.
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID = 'cierre-de-mes';
const KIND = 'month-close-reminder';
/** hora local del recordatorio */
export const REMINDER_HOUR = 9;
/** ruta que abre la notificación */
export const REMINDER_URL = '/cierre';

const supported = Platform.OS === 'android' || Platform.OS === 'ios';

/** Muestra la notificación aunque la app esté abierta. Se llama una vez al cargar la app. */
export function configureNotifications() {
  if (!supported) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Crea el canal de Android. Devuelve su id, o undefined si no se pudo: Expo Go rechaza
 * setNotificationChannelAsync (NullPointerException nativo) y ahí se usa el canal por defecto.
 */
async function ensureChannel(): Promise<string | undefined> {
  if (Platform.OS !== 'android') return undefined;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Cierre de mes',
      // existe (lo usa la doc de SDK 58); la regla no sigue los `export *` del paquete
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
    });
    return CHANNEL_ID;
  } catch (e) {
    console.warn('No se pudo crear el canal de notificaciones; se usa el canal por defecto', e);
    return undefined;
  }
}

async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

/** '2027-01-08' → Date local a las 9:00. */
function atReminderHour(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, REMINDER_HOUR, 0, 0);
}

/**
 * Reemplaza los recordatorios programados por los de `dates` (las fechas que ya pasaron
 * se ignoran). Devuelve cuántos quedaron programados.
 */
export async function scheduleMonthCloseReminders(dates: string[], body: string): Promise<number> {
  if (!supported) return 0;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.kind === KIND)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  const now = Date.now();
  const future = dates.map(atReminderHour).filter((d) => d.getTime() > now);
  if (future.length === 0) return 0;
  // En Android 13+ el permiso solo se puede pedir después de crear un canal.
  const channelId = await ensureChannel();
  if (!(await ensurePermission())) return 0;
  for (const date of future) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Hora del cierre de mes', body, data: { kind: KIND, url: REMINDER_URL } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId },
    });
  }
  return future.length;
}

/** Abre la ruta de la notificación tocada (también si abrió la app desde cerrada). */
export function subscribeToReminderTaps(open: (url: string) => void): () => void {
  if (!supported) return () => {};
  const handle = (n: Notifications.Notification) => {
    const url = n.request.content.data?.url;
    if (n.request.content.data?.kind === KIND && typeof url === 'string') {
      open(url);
      Notifications.clearLastNotificationResponse();
    }
  };
  const last = Notifications.getLastNotificationResponse();
  if (last?.notification) handle(last.notification);
  const sub = Notifications.addNotificationResponseReceivedListener((r) => handle(r.notification));
  return () => sub.remove();
}
