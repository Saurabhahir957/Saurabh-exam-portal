import { render,screen,fireEvent,within } from '@testing-library/react';
import { describe,expect,it,vi } from 'vitest';
import { NotificationInbox } from '@/components/NotificationInbox';
import { notificationCategory,sortNotifications,unreadNotifications } from '@/utils/notifications';
import type { PortalNotification } from '@/types/domain';
import { readFileSync } from 'node:fs';
const css=readFileSync('src/styles/readability.css','utf8');

const notice=(id:string,title:string,is_read:boolean,category='announcement',date='2027-01-02T08:00:00Z'):PortalNotification=>({id,user_id:'student-1',title,message:'Read the important examination update.',category,is_read,created_at:date});
const records=[notice('older','Upcoming exam',false,'exam'),notice('recent','Result published',true,'result','2027-01-02T09:00:00Z')];

describe('readable notification inbox',()=>{
  it('places unread before read and marks it explicitly with text',()=>{
    const onMarkRead=vi.fn();
    render(<NotificationInbox items={records} pendingId={null} onMarkRead={onMarkRead}/>);
    const articles=screen.getAllByRole('article');
    expect(articles[0]).toHaveTextContent('Upcoming exam');
    expect(within(articles[0]).getByText('NEW · UNREAD')).toBeInTheDocument();
    expect(within(articles[1]).queryByText('NEW · UNREAD')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('1 unread');
    fireEvent.click(screen.getByRole('button',{name:'Mark Upcoming exam as read'}));
    expect(onMarkRead).toHaveBeenCalledWith('older');
  });
  it('keeps read state and category handling independent of color',()=>{
    expect(unreadNotifications(records)).toBe(1);
    expect(sortNotifications([...records].reverse())[0].id).toBe('older');
    expect(notificationCategory('result_published')).toBe('result');
    expect(notificationCategory('future_unknown')).toBe('general');
  });
  it('keeps primary, secondary, muted and meaningful status colors above 4.5:1 in both themes',()=>{
    const vars=(block:string)=>Object.fromEntries([...block.matchAll(/(--[\w-]+)\s*:\s*(#[a-fA-F0-9]{6})/g)].map(m=>[m[1],m[2]]));
    const lum=(hex:string)=>[.2126,.7152,.0722].reduce((sum,weight,i)=>{
      const v=parseInt(hex.slice(1+i*2,3+i*2),16)/255;
      return sum+weight*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    },0);
    const ratio=(a:string,b:string)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
    for(const token of [':root {',"[data-theme='dark'] {"]){
      const c=vars(css.split(token)[1].split('}')[0]);
      for(const [fg,bg] of [['text-primary','reading-surface'],['text-secondary','reading-surface'],['text-muted','reading-surface'],['ink-link','reading-surface'],['notice-new-text','notice-new-bg'],['notice-count-text','notice-count-bg'],['success-text','success-bg'],['warning-text','warning-bg'],['danger-text','danger-bg'],['info-text','info-bg']]){
        expect(ratio(c['--'+fg],c['--'+bg]),token+' '+fg).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
