// Procedural illustration. All ridge geometry is synthetic.
(()=>{
const el=document.getElementById('print'), ctx=el.getContext('2d');
const layer=document.createElement('canvas'), c=layer.getContext('2d');
const motion=matchMedia('(prefers-reduced-motion: reduce)');
const side=600, res=2;
el.width=el.height=layer.width=layer.height=res*side;
ctx.scale(res,res);c.scale(res,res);
let seed=8923;
const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
const tau=2*Math.PI;
function dot(x,y,r,cl,a){
 c.fillStyle=cl;c.globalAlpha=a;c.beginPath();c.arc(x,y,r,0,tau);c.fill()
}
function draw(){
c.save();c.translate(305,304);c.rotate(0.32);
for(let i=0;i<2700;i++){
 const theta=rand()*tau, rad=Math.sqrt(rand())*1.47;
 const x=rad*205*Math.cos(theta),y=rad*248*Math.sin(theta);
 dot(x,y,rand()**3*1.15+.24,'#469cff',rand()*.74*Math.min(1,(1.48-rad)*3));
}
const path=document.createElementNS('http://www.w3.org/2000/svg','path');
function trace(d,ix){
 path.setAttribute('d',d);
 const len=path.getTotalLength();
 let gap=0;
 for(let l=rand()*2;l<len;l+=2.85+rand()*.33){
  let {x,y}=path.getPointAtLength(l);
  x+=Math.sin(.027*y+.013*x)*4.6+Math.sin(y*.048+.018*x)*1.5;
  y+=Math.sin(.027*x-.01*y)*3.9;
  const v=Math.hypot(x/(194+0.04*y),y/242);
  if(v>1.15)continue;
  if(rand()<.0065)gap=2+Math.floor(rand()*9);
  let fade=Math.max(0, Math.min(1,(1.042-v)*8));
  let dispersion=(1-fade)**2*40;
  const bright=Math.min(1,Math.max(0,.55-.0016*x-.0013*y+Math.cos(.023*y+.013*x)*.23+Math.sin(.024*x-.009*y)*.13+rand()*.18));
  const color='hsl('+(224-32*bright)+' 100% '+(52+23*bright)+'%)';
  const broken=gap-->0;
  let alpha=broken?.12:Math.min(1,.55+bright*.33+rand()*.36);
  if(rand()<.036)alpha*=.26;
  let radius=.79+bright*.48+rand()*.45;
  let u=x+(rand()-.5)*(.54+dispersion),w=y+(rand()-.5)*(.54+dispersion);
  dot(u,w,radius,color,alpha*(.19+.81*fade));
  dot(u,w,radius*2.35,color,.13*fade*alpha);
  if(rand()<.36)dot(u+(rand()-.5)*6,w+(rand()-.5)*7,.3+rand()*.5,color,alpha*.75);
  if(rand()<.025)dot(u,w,.72,'white',fade);
 }
}
// Each hairpin descends and sweeps into the ridges near the base.
for(let j=0;j<27;j++){
 let r=8+j*8.7, h=-20-r*1.13;
 const offset=-14+j*.35;
 let a=offset-r,b=offset+r;
 let d='M '+(a-132)+' 290 C '+(a-55)+' 184 '+(a+7)+' 87 '+a+' -20 C '+(a-4)+' '+(-20-r*.64)+' '+(offset-r*.61)+' '+h+' '+offset+' '+h+' C '+(offset+r*.61)+' '+h+' '+(b-1)+' '+(-20-r*.61)+' '+b+' -20 ';
 if(j<14){
 d+='C '+(b+2)+' 90 '+(b-38+j*2.1)+' 141 '+(b-142+j*3.8)+' 289'
 }else{
 let t=j-14;
 d+='C '+(b+1)+' 54 '+(b-12)+' '+(84-t*2)+' '+(b-39+t*3)+' '+(139-t*3)+' S '+(b-88+t*6)+' 236 '+(b+27+t*2)+' 304'
 }
 trace(d,j);
}
trace('M -14 -20 C -9 99 -54 169 -151 291');
for(let j=0;j<11;j++){
 let x=96-j*5,y=151+j*11;
 trace('M '+(x-90)+' '+(y+135)+' Q '+(x-34)+' '+(y+70)+' '+(x-11)+' '+(y+17)+' Q '+(x+3)+' '+(y-14)+' '+(x+10)+' '+(y+14)+' Q '+(x+28)+' '+(y+79)+' '+(x+102)+' '+(y+125));
}
c.restore();
}
draw();
let frame,active=true;
function paint(t=0){
 ctx.clearRect(0,0,600,600);
 ctx.globalAlpha=1;ctx.drawImage(layer,0,0,600,600);
 let y=300-192*Math.cos(t/2750+1.4);
 let line=ctx.createLinearGradient(42,0,558,0);
 for(let [stop,col] of [[0,'transparent'],[.22,'#238bff'],[.51,'#c2faff'],[.78,'#238bff'],[1,'transparent']])line.addColorStop(stop,col);
 ctx.save();ctx.fillStyle=line;ctx.globalCompositeOperation='lighter';
 ctx.shadowColor='#088cff';ctx.shadowBlur=19;
 ctx.fillRect(42,y,516,1.1);
 ctx.globalAlpha=.2;ctx.fillRect(42,y-2,516,5);
 for(let i=0;i<20;i++){ctx.globalAlpha=.02*(1-i/20);ctx.fillRect(42,y-i*2,516,2)}
 ctx.restore();
}
let last=-100;
function loop(t){if(t-last>32){paint(t);last=t}frame=requestAnimationFrame(loop)}
function update(){cancelAnimationFrame(frame);if(active&&!motion.matches)frame=requestAnimationFrame(loop);else paint()}
new IntersectionObserver(([item])=>{active=item.isIntersecting;update()}).observe(el);
motion.addEventListener('change',update);paint()
})();
