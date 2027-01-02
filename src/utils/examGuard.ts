export const HEARTBEAT_MS=8000;
export const FULLSCREEN_GRACE_MS=5000;
export const BLUR_GRACE_MS=3000;
export const PHONE_BACKGROUND_REVIEW_MS=4000;
export const DEPARTURE_COUNT_MS=5000;

export function isPhoneOrTablet():boolean {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints>0 && window.matchMedia('(pointer: coarse)').matches);
}
export function canRequestDesktopFullscreen():boolean {
  return !isPhoneOrTablet() && document.fullscreenEnabled && typeof document.documentElement.requestFullscreen==='function';
}
export async function enterDesktopFullscreen():Promise<boolean> {
  if(document.fullscreenElement)return true;
  if(!canRequestDesktopFullscreen())return false;
  try {await document.documentElement.requestFullscreen();return Boolean(document.fullscreenElement);}
  catch{return false;}
}
export function isEditable(target:EventTarget|null):boolean {
  return target instanceof Element && Boolean(target.closest('input, textarea, [contenteditable="true"]'));
}
export function restrictedShortcut(event:Pick<KeyboardEvent,'key'|'ctrlKey'|'metaKey'|'shiftKey'|'altKey'|'target'>):boolean {
  const key=event.key.toLowerCase();
  if(key==='f12')return true;
  if(!event.ctrlKey&&!event.metaKey)return false;
  if(['c','v','x','p','u'].includes(key))return true;
  if((event.shiftKey||(event.metaKey&&event.altKey))&&['i','j','c'].includes(key))return true;
  return key==='a'&&!isEditable(event.target);
}
export function narrowDesktopViewport(width:number,screenWidth:number):boolean {
  return screenWidth>0 && width>0 && width/screenWidth<0.88;
}
export function possibleMobileWindowResize(input:{width:number;height:number;referenceWidth:number;referenceHeight:number;editing:boolean;rotated:boolean}):boolean {
  if(input.editing||input.rotated||input.referenceWidth<=0||input.referenceHeight<=0)return false;
  return input.width/input.referenceWidth<.80 || input.height/input.referenceHeight<.70;
}
