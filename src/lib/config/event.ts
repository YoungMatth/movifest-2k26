export const EVENT_TIME_ZONE = "Europe/Rome";

function dateFormatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("it-IT", { ...options, timeZone: EVENT_TIME_ZONE });
}

export function formatEventTime(isoDate: string): string {
  return dateFormatter({ hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(isoDate));
}

export function formatEventDate(isoDate: string): string {
  return dateFormatter({ day: "2-digit", month: "short" }).format(new Date(isoDate));
}

export function formatEventSyncTime(isoDate: string): string {
  return dateFormatter({ hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date(isoDate));
}
