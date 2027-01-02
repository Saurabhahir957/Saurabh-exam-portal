import { Award,Bell,CalendarClock,Check,ClipboardCheck,Megaphone } from 'lucide-react';
import type { PortalNotification } from '@/types/domain';
import { notificationCategory,sortNotifications,unreadNotifications } from '@/utils/notifications';

const categoryLabels={announcement:'Announcement',exam:'Exam update',result:'Result update',certificate:'Certificate',general:'Notification'};
const categoryIcons={announcement:Megaphone,exam:CalendarClock,result:ClipboardCheck,certificate:Award,general:Bell};

export function NotificationInbox({items,onMarkRead,pendingId,loading=false}:{items:PortalNotification[];onMarkRead:(id:string)=>void;pendingId:string|null;loading?:boolean}){
  const count=unreadNotifications(items);
  return <section className="card" aria-label="Notification inbox">
    <div className="notification-inbox-heading"><h2>Inbox</h2><span role="status" className={count?'notification-new':'badge badge-muted'}>{count} unread</span></div>
    {loading?<p className="muted-copy">Loading notifications…</p>:items.length===0?<p className="muted-copy">You're all caught up. No notifications yet.</p>:<div className="notification-inbox">
      {sortNotifications(items).map(n=>{
        const category=notificationCategory(n.category||'general');const Icon=categoryIcons[category];
        return <article key={n.id} className={'notification-card'+(!n.is_read?' is-unread':'')}>
          <span className={'notification-icon notice-'+category}><Icon size={20} aria-hidden="true"/></span>
          <div className="notification-copy">
            <div className="notification-meta"><span className="notification-category">{categoryLabels[category]}</span>{!n.is_read&&<span className="notification-new">NEW · UNREAD</span>}</div>
            <h3 className="notification-title">{n.title}</h3>
            <p className="notification-message">{n.message}</p>
            <time className="notification-time" dateTime={n.created_at}>{new Date(n.created_at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</time>
          </div>
          {!n.is_read&&<button type="button" className="btn btn-secondary btn-sm" disabled={pendingId!==null} onClick={()=>onMarkRead(n.id)} aria-label={'Mark '+n.title+' as read'}><Check size={15}/>{pendingId===n.id?'Marking…':'Mark as read'}</button>}
        </article>;
      })}
    </div>}
  </section>;
}
