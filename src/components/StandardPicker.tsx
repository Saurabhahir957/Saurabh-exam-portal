import React from 'react';
import { STANDARDS, standardLabel } from '@/utils/standards';
export const StandardSelect:React.FC<{id:string;value:string;onChange:(v:string)=>void}> = ({id,value,onChange})=>(
  <select id={id} aria-label="Standard" className="form-control" value={value} onChange={e=>onChange(e.target.value)} required>
    <option value="">Select your standard</option>
    {STANDARDS.map(s=><option key={s} value={s}>{standardLabel(s)}</option>)}
  </select>
);
export const AdminStandardSelect:React.FC<{id:string;value:string;onChange:(v:string)=>void}> = ({id,value,onChange})=>(
  <select id={id} aria-label="Standard" className="form-control" value={value} onChange={e=>onChange(e.target.value)} required>
    {!STANDARDS.some(s=>standardLabel(s)===value)&&<option value={value}>{value||'Select standard'}</option>}
    {STANDARDS.map(s=><option key={s} value={standardLabel(s)}>{standardLabel(s)}</option>)}
  </select>
);
