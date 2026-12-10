// Rendering/simulation adapter: consumes intent; never selects behaviour.
export class SmokeParticleAdapter {
  constructor(canvas) {
    this.canvas=canvas; this.ctx=canvas.getContext("2d");
    this.particles=[];this.sx=500;this.sy=455;
  }
  emit(n=350, energy=.8) {
    for(let i=0;i<n;i++){
      const a=Math.random()*Math.PI*2, v=(1.2+Math.random()*3.2)*(.45+energy);
      this.particles.push({x:this.sx+Math.random()*14-7,y:this.sy+Math.random()*12-6,
        vx:Math.cos(a)*v,vy:Math.sin(a)*v-1.1,age:0,life:180+Math.random()*220,size:5+Math.random()*11,seed:Math.random()*100});
    }
    if(this.particles.length>2400)this.particles.splice(0,this.particles.length-2400);
  }
  step(dt, world, execution) {
    const intent=execution.behaviour?.intent ?? "radial-expansion";
    const c=this.ctx, W=this.canvas.width,H=this.canvas.height;
    for(let i=this.particles.length-1;i>=0;i--){
      const p=this.particles[i];p.age+=dt;
      if(p.age>p.life){this.particles.splice(i,1);continue;}
      p.vx += world.wind*world.windDirection*.065*dt + Math.sin((p.y+p.seed)*.018+performance.now()*.001)*.012*dt;
      p.vy -= world.heat*.045*dt;
      if(intent==="radial-expansion"&&p.age<95){p.vx+=(p.x-this.sx)*.000018*dt;p.vy+=(p.y-this.sy)*.000018*dt;}
      if(intent==="buoyant-rise")p.vy-=.012*dt;
      if(intent==="airflow-drift")p.vx+=world.wind*world.windDirection*.055*dt;
      if(intent==="obstacle-deflection"&&p.x>630&&p.y>570-(35+world.obstacles*145)-p.size){p.vy-=.035*dt;p.vx-=.018*dt;}
      if(intent==="opening-seeking"&&world.environment!=="open")p.vx+=(890-p.x)*.000025*dt;
      if(intent==="confined-flow"&&world.environment!=="open"){if(p.x<100)p.vx+=.04*dt;if(p.x>890)p.vx-=.04*dt;p.vy*=.998;}
      if(intent==="dispersal"){p.vx*=1.002;p.vy*=.999;}
      p.vx*=.997;p.vy*=.998;p.x+=p.vx*dt*2.2;p.y+=p.vy*dt*2.2;
      if(p.y>560-p.size){p.y=560-p.size;p.vy=-Math.abs(p.vy)*.35;p.vx*=.94;}
      if(world.environment==="room"||world.environment==="chamber"){
        if(p.x<100&&p.y>145){p.x=100;p.vx=Math.abs(p.vx)*.35;}
        if(p.x>890&&p.y>145){const oy=320-world.opening*100,oh=Math.max(30,world.opening*200);if(p.y<oy||p.y>oy+oh){p.x=890;p.vx=-Math.abs(p.vx)*.35;}}
        if(p.y<155&&p.x>90&&p.x<890){p.y=155;p.vy=Math.abs(p.vy)*.25;}
      } else if(world.environment==="corridor"){
        if(p.x<85){p.x=85;p.vx=Math.abs(p.vx)*.4;}if(p.x>915){p.x=915;p.vx=-Math.abs(p.vx)*.4;}if(p.y<215){p.y=215;p.vy=Math.abs(p.vy)*.25;}
      }
      const oh=35+world.obstacles*145,ox=650,ow=38+world.obstacles*38;
      if(world.obstacles>.03&&p.x>ox-p.size&&p.x<ox+ow+p.size&&p.y>570-oh-p.size&&p.y<570){p.x=ox-p.size;p.vx=intent==="obstacle-deflection"?-Math.abs(p.vx)*.25:-Math.abs(p.vx)*.4;}
    }
  }
  draw(world, overlayText="") {
    const c=this.ctx,W=this.canvas.width,H=this.canvas.height;
    c.fillStyle="#071019";c.fillRect(0,0,W,H);
    const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,"#0b1b27");g.addColorStop(1,"#111b20");c.fillStyle=g;c.fillRect(0,0,W,H);
    c.strokeStyle="#233d49";c.lineWidth=2;c.beginPath();c.moveTo(0,570);c.lineTo(W,570);c.stroke();
    c.fillStyle="#14242b";c.fillRect(0,572,W,73);
    c.strokeStyle="#59717c";c.lineWidth=9;c.lineCap="square";
    if(world.environment==="room"||world.environment==="chamber"){
      c.beginPath();c.moveTo(90,570);c.lineTo(90,145);c.lineTo(890,145);c.lineTo(890,570);c.stroke();
      c.clearRect(880,320-world.opening*100,25,Math.max(30,world.opening*200));
      c.strokeStyle="#88b8c3";c.lineWidth=3;c.strokeRect(883,320-world.opening*100,13,Math.max(30,world.opening*200));
    }else if(world.environment==="corridor"){c.beginPath();c.moveTo(80,570);c.lineTo(80,205);c.moveTo(920,570);c.lineTo(920,205);c.moveTo(80,205);c.lineTo(920,205);c.stroke();}
    if(world.obstacles>.03){const oh=35+world.obstacles*145;c.fillStyle="#34434a";c.fillRect(650,570-oh,38+world.obstacles*38,oh);c.strokeStyle="#647b83";c.lineWidth=2;c.strokeRect(650,570-oh,38+world.obstacles*38,oh);}
    c.fillStyle="#e2b77a";c.beginPath();c.arc(this.sx,this.sy,7,0,Math.PI*2);c.fill();
    c.fillStyle="#d2b78c";c.font="12px system-ui";c.fillText("EMISSION SOURCE",this.sx+15,this.sy+5);
    if(world.wind>.04){c.strokeStyle="rgba(142,210,223,.55)";c.lineWidth=2;for(let i=0;i<5;i++){let x=110+i*175,y=85+(i%2)*25,dx=world.windDirection>=0?1:-1,len=35+world.wind*55;c.beginPath();c.moveTo(x,y);c.lineTo(x+dx*len,y);c.stroke();}}
    c.save();c.globalCompositeOperation="screen";
    for(const p of this.particles){const fade=Math.max(0,1-p.age/p.life),r=p.size*(.75+fade*.6),a=(.035+fade*.085)*(.6+p.size/20),gr=c.createRadialGradient(p.x,p.y,0,p.x,p.y,r);gr.addColorStop(0,`rgba(190,211,218,${a})`);gr.addColorStop(.55,`rgba(132,164,177,${a*.55})`);gr.addColorStop(1,"rgba(90,120,136,0)");c.fillStyle=gr;c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fill();}
    c.restore();
    c.fillStyle="rgba(5,12,18,.75)";c.fillRect(18,18,330,65);c.fillStyle="#a8d7e0";c.font="bold 12px system-ui";c.fillText("ENTITY INTENT · "+overlayText,30,43);c.fillStyle="#b8cbd2";c.font="11px system-ui";c.fillText("Rendered by SmokeParticleAdapter",30,65);
  }
}
