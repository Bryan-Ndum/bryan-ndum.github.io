const nav=document.querySelector('nav'),menu=document.querySelector('.toggle');
function openMenu(value){menu.setAttribute('aria-expanded',value);nav.classList.toggle('open',value)}
menu.onclick=()=>openMenu(!nav.classList.contains('open'));
document.addEventListener('click',e=>{if(!menu.contains(e.target))openMenu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){openMenu(false);menu.focus()}});
const links=[...nav.children];
function highlight(){
 let active=links.filter(a=>document.querySelector(a.hash).getBoundingClientRect().top<innerHeight*.32).pop()||links[0];
 if(innerHeight+scrollY>=document.documentElement.scrollHeight-4)active=links.at(-1);
 links.forEach(a=>{a.classList.toggle('active',a===active);if(a===active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
}
addEventListener('scroll',highlight,{passive:true});addEventListener('resize',highlight);highlight();
document.querySelectorAll('[data-open]').forEach(b=>{
 const modal=document.getElementById(b.dataset.open);
 b.onclick=()=>modal.showModal();
 modal.onclick=e=>{if(e.target===modal){let r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}}
});
// Three original plots for the project covers.
document.querySelectorAll('.cover canvas').forEach((canvas,n)=>{
 const c=canvas.getContext('2d');c.translate(420,200);c.lineWidth=1.6;
 const hue=[213,178,254][n];
 let glow=c.createRadialGradient(0,0,20,0,0,390);glow.addColorStop(0,'hsla('+hue+',90%,50%,.23)');glow.addColorStop(1,'transparent');
 c.fillStyle=glow;c.fillRect(-420,-200,840,400);
 c.globalCompositeOperation='lighter';
 for(let j=0;j<44;j++){
  c.strokeStyle='hsla('+(hue-j*.46)+',95%,65%,'+(.26+.32*Math.sin(j*.25)**2)+')';c.beginPath();
  for(let i=0;i<=500;i++){
   let t=i/500,a=t*Math.PI*2,x,y;
   if(n===0){let r=115+31*Math.sin(3*a-j*.085);x=r*Math.cos(a+j*.026)*1.25;y=r*Math.sin(a+j*.026)}
   if(n===1){x=t*850-425;y=(j-22)*2.8+110*Math.sin(t*14+j*.08)*Math.exp(-x*x/42000)+55*Math.cos(t*22-j*.05)*Math.exp(-x*x/39000)}
   if(n===2){let r=125-j*1.35;x=r*Math.cos(a)*1.56+Math.sin(j*.14)*35;y=r*Math.sin(a)*.61+j*4.15-85+Math.cos(a)*35}
   c.lineTo(x,y);
  }
  c.stroke()
 }
});
