// Lightweight 2D visual adapter. It executes gecko intent; it does not choose intent.
export class GeckoAdapter {
 constructor(canvas){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.x=500;this.y=500;this.phase=0;this.intent='observe';this.target=500;this.facing=1;}
 step(dt,w,execution){
  const next=execution.behaviour?.intent||'observe';
  if(next!==this.intent){this.intent=next;}
  this.phase+=dt;
  if(this.intent==='retreat'||this.intent==='shelter')this.target=160;
  else if(this.intent==='shade')this.target=250;
  else if(this.intent==='explore')this.target=260+((Math.sin(this.phase*.10)+1)*.5)*480;
  else if(this.intent==='bask')this.target=680;
  const speed=this.intent==='observe'?0.035:this.intent==='retreat'?0.10:0.055;
  const previous=this.x;
  this.x+=(this.target-this.x)*Math.min(.12,speed*dt);
  if(Math.abs(this.x-previous)>.02)this.facing=this.x>=previous?1:-1;
  this.y=500+Math.sin(this.phase*.07)*2;
 }
 draw(w,label=''){const c=this.ctx,W=this.canvas.width,H=this.canvas.height;c.clearRect(0,0,W,H);
  const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,'#10232c');g.addColorStop(1,'#17231f');c.fillStyle=g;c.fillRect(0,0,W,H);
  c.fillStyle='#263c35';c.fillRect(0,540,W,105);c.fillStyle='#344a3d';c.fillRect(75,440,850,100);
  c.fillStyle='#8a7658';c.beginPath();c.ellipse(700,505,115,34,0,0,Math.PI*2);c.fill();
  c.fillStyle='#10191b';c.beginPath();c.moveTo(90,540);c.lineTo(125,420);c.lineTo(250,420);c.lineTo(285,540);c.closePath();c.fill();
  c.strokeStyle='rgba(255,218,145,.55)';c.lineWidth=3;c.beginPath();c.arc(700,495,54,-Math.PI,0);c.stroke();
  c.fillStyle='#b7d6dc';c.font='13px system-ui';c.fillText('SHADE / COVER',100,405);c.fillText('WARM BASKING SURFACE',625,450);
  const x=this.x,y=this.y;c.save();c.translate(x,y);c.scale(this.facing,1);
  c.strokeStyle='#a9c77b';c.lineWidth=12;c.lineCap='round';c.beginPath();c.moveTo(-24,0);c.quadraticCurveTo(-70,-24,-92,-5);c.stroke();
  c.fillStyle='#9ebc70';c.beginPath();c.ellipse(0,0,35,17,0,0,Math.PI*2);c.fill();c.beginPath();c.ellipse(30,-8,17,13,0,0,Math.PI*2);c.fill();
  c.fillStyle='#18251b';c.beginPath();c.arc(36,-12,3.5,0,Math.PI*2);c.fill();
  c.strokeStyle='#9ebc70';c.lineWidth=5;for(const sx of [-18,14])for(const sy of [-10,10]){c.beginPath();c.moveTo(sx,sy);c.lineTo(sx+5,sy+14);c.lineTo(sx+13,sy+14);c.stroke();}
  c.restore();
  c.fillStyle='rgba(4,12,15,.78)';c.fillRect(18,18,390,66);c.fillStyle='#a8d7e0';c.font='bold 13px system-ui';c.fillText('GECKO ENTITY · '+label,30,43);c.fillStyle='#d4e0d7';c.font='12px system-ui';c.fillText('Behaviour intent: '+this.intent.toUpperCase(),30,66);
 }
 reset(){this.x=500;this.target=500;this.phase=0;this.intent='observe';this.facing=1;}
}
