import { StudentReminders } from '@/components/StudentReminders';
import { NotificationInbox } from '@/components/NotificationInbox';
import React,{ useCallback,useEffect,useRef,useState } from 'react';
import { Send } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getDataService } from '@/services/dataService';
import { isAdminRole,type PortalNotification } from '@/types/domain';
import { notifyInboxChanged } from '@/utils/notifications';

export const NotificationsPage:React.FC=()=>{
  const {user}=useAuth();
  const userId=user?.id;
  const [items,setItems]=useState<PortalNotification[]>([]);
  const [title,setTitle]=useState('');
  const [message,setMessage]=useState('');
  const [statusMsg,setStatusMsg]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  const [pendingId,setPendingId]=useState<string|null>(null);
  const [sending,setSending]=useState(false);
  const request=useRef(0);
  const invalidate=useCallback(()=>{request.current++;},[]);
  const load=useCallback(async()=>{
    const current=++request.current;
    try {
      const list=await getDataService().listNotifications();
      if(current===request.current){setItems(list.filter(n=>n.user_id===userId||n.user_id==='all_admins'));setError('');}
    }catch(e){if(current===request.current)setError(e instanceof Error?e.message:'Could not load notifications.');}
    finally{if(current===request.current)setLoading(false);}
  },[userId]);
  useEffect(()=>{
    setItems([]);setLoading(true);void load();
    const timer=window.setInterval(()=>{if(!document.hidden)void load();},30000);
    return()=>{invalidate();window.clearInterval(timer);};
  },[load,invalidate]);
  const handleMarkRead=async(id:string)=>{
    if(pendingId)return;
    setPendingId(id);setError('');
    try{await getDataService().markNotificationRead(id);setItems(old=>old.map(n=>n.id===id?{...n,is_read:true}:n));notifyInboxChanged();await load();}
    catch(e){setError(e instanceof Error?e.message:'Could not mark this notification as read.');}
    finally{setPendingId(null);}
  };
  const handleBroadcast=async(e:React.FormEvent)=>{
    e.preventDefault();if(!title.trim()||!message.trim()||sending)return;
    setSending(true);setError('');setStatusMsg('');
    try {
      await getDataService().sendNotification({title:title.trim(),message:message.trim(),category:'announcement'});
      setTitle('');setMessage('');setStatusMsg('Announcement sent.');await load();
    }catch(e){setError(e instanceof Error?e.message:'Announcement failed.');}
    finally{setSending(false);}
  };
  return <div>
    <div className="page-header"><div><h1>Notifications &amp; Announcements</h1><p className="page-subtitle">Exam schedules, results, certificates and important updates.</p></div></div>
    {statusMsg&&<div className="alert alert-success" role="status">{statusMsg}</div>}
    {error&&<div className="alert alert-danger" role="alert">{error}</div>}
    {isAdminRole(user?.role)&&<form onSubmit={handleBroadcast} className="card" style={{marginBottom:'1.25rem'}}>
      <h2>Send Student Announcement</h2>
      <div className="form-group"><label className="form-label" htmlFor="announcement-title">Announcement title</label><input id="announcement-title" className="form-control" value={title} onChange={e=>setTitle(e.target.value)} maxLength={180} required/></div>
      <div className="form-group"><label className="form-label" htmlFor="announcement-message">Message</label><textarea id="announcement-message" rows={3} className="form-control" value={message} onChange={e=>setMessage(e.target.value)} maxLength={4000} required/></div>
      <button type="submit" className="btn btn-primary" disabled={sending}><Send size={15}/>{sending?'Sending…':'Broadcast notification'}</button>
    </form>}
    <NotificationInbox items={items} pendingId={pendingId} onMarkRead={id=>void handleMarkRead(id)} loading={loading}/>
    {user&&!isAdminRole(user.role)&&<div style={{marginTop:'1rem'}}><StudentReminders/></div>}
  </div>;
};
