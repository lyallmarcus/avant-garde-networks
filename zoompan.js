// zoompan.js: fit a diagram to its box, then zoom and pan it with buttons, the wheel, a drag or a pinch.
// Used by every diagram page. No dependencies.
//
// ZoomPan({
//   box:      element whose size is the visible area (it receives the pointer events)
//   size:     () => [W, H], the drawing's size in its own units
//   apply:    (s, tx, ty) => {...}: draw at s pixels per unit, with the drawing's top-left at (tx, ty) in the box
//   canPan:   (event) => bool, false leaves a drag to the page (default: not on things with a pointer or grab cursor)
//   rect:     () => {left, top, width, height} of the box on screen (default: box.getBoundingClientRect())
//   events:   element or window that listens for pointer and wheel events (default: box)
//   controls: element to hold the buttons (default: box); widthBtn: true adds a "fit width" button
// })
(function(){
const CSS=`.zp-ctl{position:absolute;right:10px;top:10px;z-index:5000;display:grid;grid-template-columns:repeat(3,30px);gap:3px;user-select:none;-webkit-user-select:none}
.zp-ctl button{width:30px;height:30px;padding:0;border:1px solid #d3d1c7;border-radius:6px;background:rgba(255,255,255,.92);color:#1f1e1c;font:15px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 2px rgba(0,0,0,.06)}
.zp-ctl button:hover{background:#f1efe8}.zp-ctl .sp{width:30px;height:30px}
.zp-ctl.zp-v{grid-template-columns:30px}.zp-ctl.zp-v .pct{grid-column:1}
.zp-ctl .pct{grid-column:1/4;font:11px system-ui,sans-serif;color:#6b6a65;text-align:center;background:rgba(255,255,255,.85);border-radius:5px;padding:1px 0}
.zp-grab,.zp-grab *{cursor:grabbing!important;user-select:none!important;-webkit-user-select:none!important}`;
function addCSS(){if(document.getElementById("zp-css"))return;const s=document.createElement("style");s.id="zp-css";s.textContent=CSS;document.head.appendChild(s);}
const INTERACTIVE=/^(pointer|grab|grabbing|move|text|col-resize|row-resize|ew-resize|ns-resize)$/;
function defaultCanPan(e){let el=e.target;if(el.closest&&el.closest("a,button,input,select,textarea,label,summary,.zp-ctl"))return false;
 const c=getComputedStyle(el).cursor;return !INTERACTIVE.test(c);}

window.ZoomPan=function(o){
 addCSS();
 const box=o.box,ev=o.events||box,rectOf=o.rect||(()=>box.getBoundingClientRect()),canPan=o.canPan||defaultCanPan;
 let k=1,px=0,py=0; // zoom on top of the fitted view, and pan (box pixels) from the centred position
 // box size in its own layout pixels (it may sit inside a scaled parent)
 function geo(){const r=rectOf(),[W,H]=o.size();const bw=o.rect?r.width:(box.clientWidth||r.width),bh=o.rect?r.height:(box.clientHeight||r.height);
  const s0=Math.min(bw/W,bh/H);return {r,W,H,bw,bh,s0,sx:r.width/bw||1,sy:r.height/bh||1};}
 const maxK=g=>Math.max(4,4/g.s0);
 function clamp(g){k=Math.max(1,Math.min(maxK(g),k));
  const s=g.s0*k,lx=Math.max(0,(g.W*s-g.bw)/2),ly=Math.max(0,(g.H*s-g.bh)/2);
  px=Math.max(-lx,Math.min(lx,px));py=Math.max(-ly,Math.min(ly,py));}
 let pct=null;
 function update(){const g=geo();if(!g.W||!g.H||!g.bw||!g.bh)return;clamp(g);const s=g.s0*k;
  o.apply(s,g.bw/2-g.W*s/2+px,g.bh/2-g.H*s/2+py);if(pct)pct.textContent=Math.round(k*100)+"%";}
 // point in box pixels from a client point
 function local(cx,cy){const g=geo();return [(cx-g.r.left)/g.sx,(cy-g.r.top)/g.sy];}
 function zoomAt(f,lx,ly){const g=geo();if(lx===undefined){lx=g.bw/2;ly=g.bh/2;}
  const nk=Math.max(1,Math.min(maxK(g),k*f)),r=nk/k;
  px=(lx-g.bw/2)-((lx-g.bw/2)-px)*r;py=(ly-g.bh/2)-((ly-g.bh/2)-py)*r;k=nk;update();}
 function panBy(dx,dy){px+=dx;py+=dy;update();}
 function reset(){k=1;px=0;py=0;update();}
 function fitWidth(){const g=geo();k=Math.max(1,(g.bw/g.W)/g.s0);px=0;const s=g.s0*k;py=Math.abs(g.H*s-g.bh)/2;update();}
 // wheel and trackpad pinch
 ev.addEventListener("wheel",e=>{if(e.target.closest&&e.target.closest(".zp-ctl"))return;
  if(o.wheelOK&&!o.wheelOK(e))return;e.preventDefault();
  const d=e.deltaMode===1?e.deltaY*18:e.deltaY,[lx,ly]=local(e.clientX,e.clientY);zoomAt(Math.exp(-d*(e.ctrlKey?0.01:0.0016)),lx,ly);},{passive:false});
 // drag to pan, pinch to zoom
 const ptrs=new Map();let drag=null,pinch=null,dragged=0;
 ev.addEventListener("pointerdown",e=>{
  if(e.pointerType==="touch")ptrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),m:[(a[0]+b[0])/2,(a[1]+b[1])/2]};drag=null;return;}
  if(!(e.button===0||e.button===1||e.button===2))return;
  if(!canPan(e))return;
  drag={x:e.clientX,y:e.clientY,id:e.pointerId,moved:false};dragged=0;});
 window.addEventListener("pointermove",e=>{
  if(ptrs.has(e.pointerId))ptrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(pinch&&ptrs.size===2){const [a,b]=[...ptrs.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]),m=[(a[0]+b[0])/2,(a[1]+b[1])/2],g=geo();
   px+=(m[0]-pinch.m[0])/g.sx;py+=(m[1]-pinch.m[1])/g.sy;const [lx,ly]=local(m[0],m[1]);zoomAt(d/pinch.d,lx,ly);pinch={d,m};dragged=99;return;}
  if(!drag||e.pointerId!==drag.id)return;const g=geo(),dx=(e.clientX-drag.x)/g.sx,dy=(e.clientY-drag.y)/g.sy;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  if(!drag.moved){drag.moved=true;document.documentElement.classList.add("zp-grab");}
  drag.x=e.clientX;drag.y=e.clientY;dragged+=Math.abs(dx)+Math.abs(dy);const sel=window.getSelection&&getSelection();if(sel&&sel.rangeCount)sel.removeAllRanges();panBy(dx,dy);});
 function end(e){ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;if(drag&&e.pointerId===drag.id){drag=null;document.documentElement.classList.remove("zp-grab");}}
 window.addEventListener("pointerup",end);window.addEventListener("pointercancel",end);
 // a drag that panned is not a click
 ev.addEventListener("click",e=>{if(dragged>4){e.stopPropagation();e.preventDefault();dragged=0;}},true);
 ev.addEventListener("contextmenu",e=>{if(dragged>4)e.preventDefault();});
 // keyboard: + - 0
 window.addEventListener("keydown",e=>{const t=e.target.tagName;if(t==="INPUT"||t==="SELECT"||t==="TEXTAREA"||e.metaKey||e.ctrlKey||e.altKey)return;
  if(e.key==="+"||e.key==="="){zoomAt(1.25);e.preventDefault();}else if(e.key==="-"||e.key==="_"){zoomAt(1/1.25);e.preventDefault();}else if(e.key==="0"){reset();e.preventDefault();}});
 // buttons
 const holder=o.controls||box;if(holder!==document.body&&getComputedStyle(holder).position==="static")holder.style.position="relative";
 const c=document.createElement("div");c.className="zp-ctl";
 const btn=(t,title,f)=>{const b=document.createElement("button");b.type="button";b.textContent=t;b.title=title;b.setAttribute("aria-label",title);b.onclick=e=>{e.stopPropagation();f();};return b;};
 const sp=()=>{const d=document.createElement("span");d.className="sp";return d;};
 const step=()=>{const g=geo();return [g.bw/5,g.bh/5];};
 const B={in:btn("+","Zoom in (+)",()=>zoomAt(1.4)),out:btn("−","Zoom out (−)",()=>zoomAt(1/1.4)),fit:btn("⤢","Fit the whole diagram (0)",reset),
  up:btn("↑","Pan up",()=>panBy(0,step()[1])),dn:btn("↓","Pan down",()=>panBy(0,-step()[1])),lt:btn("←","Pan left",()=>panBy(step()[0],0)),rt:btn("→","Pan right",()=>panBy(-step()[0],0)),
  w:o.widthBtn?btn("↔","Fit the width",fitWidth):null};
 if(o.vertical){c.classList.add("zp-v");c.append(B.in,B.out,B.fit,...(B.w?[B.w]:[]),B.up,B.lt,B.rt,B.dn);}
 else c.append(B.in,B.up,B.out,B.lt,B.fit,B.rt,B.w||sp(),B.dn,sp());
 pct=document.createElement("div");pct.className="pct";pct.title="Zoom · drag to pan · wheel or pinch to zoom";c.appendChild(pct);
 holder.appendChild(c);
 if(o.ctlStyle)Object.assign(c.style,o.ctlStyle);
 window.addEventListener("resize",update);
 if(window.ResizeObserver&&!o.rect)new ResizeObserver(update).observe(box);
 update();
 return {update,reset,fitWidth,zoomAt,panBy,get k(){return k;},controls:c};
};
// for SVG pages: drive the svg's viewBox
window.ZoomPan.svg=function(svg,box,size,extra){
 svg.setAttribute("preserveAspectRatio","xMinYMin meet");
 return window.ZoomPan(Object.assign({box,size,widthBtn:true,apply:(s,tx,ty)=>{
  svg.setAttribute("viewBox",`${-tx/s} ${-ty/s} ${box.clientWidth/s} ${box.clientHeight/s}`);}},extra||{}));
};
})();
