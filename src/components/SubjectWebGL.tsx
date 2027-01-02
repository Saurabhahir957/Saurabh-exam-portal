import { useEffect,useRef,useState } from 'react';
import type { SubjectVisualKind } from '@/utils/subjectVisual';

const vertexSource=`
attribute vec3 a_position;
uniform float u_time;
void main(){
 float x=u_time*.45, y=.40+sin(u_time*.19)*.16;
 vec3 p=a_position;
 p=vec3(cos(x)*p.x+sin(x)*p.z,p.y,-sin(x)*p.x+cos(x)*p.z);
 p=vec3(p.x,cos(y)*p.y-sin(y)*p.z,sin(y)*p.y+cos(y)*p.z);
 float depth=3.8+p.z;
 gl_Position=vec4(p.xy*2.35/depth,p.z*.15,1.0);
}`;
const fragmentSource=`precision mediump float; uniform vec4 u_color; void main(){gl_FragColor=u_color;}`;
type V=[number,number,number];
function lines(kind:SubjectVisualKind):Float32Array{
  const vertices:number[]=[];
  const line=(a:V,b:V)=>vertices.push(...a,...b);
  const curve=(f:(t:number)=>V,segments=64)=>{for(let i=0;i<segments;i++)line(f(i*2*Math.PI/segments),f((i+1)*2*Math.PI/segments));};
  if(kind==='geography'){
    for(let lat=-60;lat<=60;lat+=30){const t=lat*Math.PI/180;curve(a=>[Math.cos(t)*Math.cos(a),Math.sin(t),Math.cos(t)*Math.sin(a)]);}
    for(let i=0;i<6;i++){const a=i*Math.PI/6;curve(t=>[Math.sin(t)*Math.cos(a),Math.cos(t),Math.sin(t)*Math.sin(a)]);}
    curve(t=>[1.13*Math.cos(t),.15*Math.sin(t),1.13*Math.sin(t)]);
  }else if(kind==='physics'){
    for(let i=0;i<3;i++){const a=i*Math.PI/3;curve(t=>[Math.cos(t)*1.14*Math.cos(a)-Math.sin(t)*.4*Math.sin(a),Math.cos(t)*1.14*Math.sin(a)+Math.sin(t)*.4*Math.cos(a),.8*Math.sin(t)]);}
    for(let i=0;i<3;i++)curve(t=>i===0?[.24*Math.cos(t),.24*Math.sin(t),0]:i===1?[.24*Math.cos(t),0,.24*Math.sin(t)]:[0,.24*Math.cos(t),.24*Math.sin(t)]);
  }else{
    const point=(i:number):V=>[(i&1?1:-1)*.64,(i&2?1:-1)*.64,(i&4?1:-1)*.64];
    for(let i=0;i<8;i++)for(const mask of [1,2,4])if(i<(i^mask))line(point(i),point(i^mask));
    for(let i=0;i<4;i++)line(point(i),point(7-i));
    curve(t=>[1.16*Math.cos(t),0,1.16*Math.sin(t)]);
  }
  return new Float32Array(vertices);
}
let activeContexts=0;
export function SubjectWebGL({kind}:{kind:SubjectVisualKind}){
  const ref=useRef<HTMLCanvasElement>(null);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    const canvas=ref.current;
    if(!canvas||typeof WebGLRenderingContext==='undefined'||typeof IntersectionObserver==='undefined')return;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible=false,cleanup:(()=>void)|undefined;
    function stop(){cleanup?.();cleanup=undefined;setReady(false);}
    function start(){
      if(cleanup||!visible||document.hidden||document.documentElement.dataset.motion==='off'||reduced.matches||canvas!.closest('.exam-focus')||activeContexts>=4)return;
      const target=canvas!;
      const gl=target.getContext('webgl',{alpha:true,antialias:true,powerPreference:'low-power'});
      if(!gl)return;
      const create=(type:number,source:string)=>{const shader=gl.createShader(type);if(!shader)return null;gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)){gl.deleteShader(shader);return null;}return shader;};
      const vs=create(gl.VERTEX_SHADER,vertexSource),fs=create(gl.FRAGMENT_SHADER,fragmentSource),program=gl.createProgram();
      const buffer=gl.createBuffer();
      if(!vs||!fs||!program||!buffer){if(vs)gl.deleteShader(vs);if(fs)gl.deleteShader(fs);if(program)gl.deleteProgram(program);if(buffer)gl.deleteBuffer(buffer);return;}
      gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteShader(vs);gl.deleteShader(fs);gl.deleteProgram(program);gl.deleteBuffer(buffer);return;}
      const vertices=lines(kind);
      gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
      const position=gl.getAttribLocation(program,'a_position');gl.enableVertexAttribArray(position);gl.vertexAttribPointer(position,3,gl.FLOAT,false,0,0);
      const time=gl.getUniformLocation(program,'u_time');
      const color=gl.getUniformLocation(program,'u_color');
      const rgb=kind==='geography'?[.18,.67,.80]:kind==='physics'?[.25,.67,.92]:[.18,.47,.86];
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.clearColor(0,0,0,0);
      activeContexts++;let frame=0;let last=0;
      const draw=(now:number)=>{
        frame=requestAnimationFrame(draw);
        if(now-last<33)return;last=now;
        const size=Math.max(64,Math.min(360,Math.round(Math.max(target.clientWidth,target.clientHeight)*Math.min(window.devicePixelRatio||1,1.5))));
        if(target.width!==size||target.height!==size){target.width=size;target.height=size;}
        gl.viewport(0,0,size,size);gl.clear(gl.COLOR_BUFFER_BIT);gl.uniform1f(time,now/1000);
        gl.uniform4f(color,rgb[0],rgb[1],rgb[2],.65);gl.drawArrays(gl.LINES,0,vertices.length/3);
      };
      frame=requestAnimationFrame(draw);setReady(true);
      cleanup=()=>{cancelAnimationFrame(frame);gl.deleteBuffer(buffer);gl.deleteShader(vs);gl.deleteShader(fs);gl.deleteProgram(program);activeContexts--;};
    }
    function sync(){if(!visible||document.hidden||document.documentElement.dataset.motion==='off'||reduced.matches){stop();}else start();}
    const observer=new IntersectionObserver(entries=>{visible=Boolean(entries[0]?.isIntersecting);sync();});
    observer.observe(canvas);
    const mutation=new MutationObserver(sync);mutation.observe(document.documentElement,{attributes:true,attributeFilter:['data-motion']});
    document.addEventListener('visibilitychange',sync);reduced.addEventListener('change',sync);
    const lost=(event:Event)=>{event.preventDefault();stop();};
    canvas.addEventListener('webglcontextlost',lost);
    return()=>{observer.disconnect();mutation.disconnect();document.removeEventListener('visibilitychange',sync);reduced.removeEventListener('change',sync);canvas.removeEventListener('webglcontextlost',lost);cleanup?.();};
  },[kind]);
  return <canvas ref={ref} className={'subject-webgl'+(ready?' subject-webgl--ready':'')} aria-hidden="true"/>;
}
