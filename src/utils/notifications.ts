import type { PortalNotification } from '@/types/domain';
export const NOTIFICATION_REFRESH_EVENT='sep-notifications-changed';
export const notifyInboxChanged=()=>window.dispatchEvent(new Event(NOTIFICATION_REFRESH_EVENT));
export const unreadNotifications=(items:PortalNotification[])=>items.filter(n=>!n.is_read).length;
export function sortNotifications(items:PortalNotification[]) {
  return [...items].sort((a,b)=>Number(a.is_read)-Number(b.is_read)||Date.parse(b.created_at)-Date.parse(a.created_at));
}
export function notificationCategory(category:string):'announcement'|'exam'|'result'|'certificate'|'general' {
  const key=category.toLowerCase();
  if(key.includes('certificate'))return 'certificate';
  if(key.includes('result')||key.includes('evaluat'))return 'result';
  if(key.includes('exam')||key.includes('test')||key.includes('schedule'))return 'exam';
  if(key.includes('announcement'))return 'announcement';
  return 'general';
}
