/* Original reward meshes. Model coordinates use +Z toward the viewer.
   Software projection keeps the small models usable offline and without WebGL. */
(function () {
  'use strict';
  const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
  const gold = ['#fffde1','#fff166','#ffb309','#ff7500','#a43509','#592443'];
  const ice = ['#e5ffff','#8ffcff','#00cdff','#1664ff','#2635c0','#151558'];
  const violet = ['#fff4ff','#ffb7ff','#ec65ff','#973dff','#5414bc','#270c69'];
  const rose = ['#ffffce','#ffb58f','#ff5e7b','#ef195c','#941269','#3d0c42'];
  const mint = ['#eafff8','#74ffdb','#00e8c1','#0090c6','#14529a','#172565'];
  const ink = '#19133f';
  function star(n, inner) {
    return Array.from({length:2*n},(_,i)=>{
      const r=i%2 ? inner : 1, a=i*Math.PI/n;
      return [sin(a)*r,-cos(a)*r];
    });
  }
  const spark=star(4,.34), classic=star(5,.54), hex=star(6,.99);
  const coupon=[[-1,-.48],[-.93,-.56],[.93,-.56],[1,-.48],[1,-.18],[.88,-.11],[.84,0],[.88,.11],[1,.18],[1,.48],[.93,.56],[-.93,.56],[-1,.48],[-1,.18],[-.88,.11],[-.84,0],[-.88,-.11],[-1,-.18]];
  function path(c,points) {
    c.beginPath(); c.moveTo(...points[0]); for(let i=1;i<points.length;i++)c.lineTo(...points[i]); c.closePath();
  }
  function grad(c,x,y,u,v,colors) {
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s));return g;
  }
  function glow(c,x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
  }
  function glint(c,x,y,r,angle=0) {
    c.save();c.translate(x,y);c.rotate(angle);
    glow(c,0,0,r*1.65,'#fff8bda8');
    c.scale(r,r);path(c,star(4,.19));c.fillStyle='white';c.fill();c.restore();
  }

  // Each object has its own rotation, perspective and face list, sorted back to front.
  function model(ctx,x,y,r,yaw,pitch,roll) {
    const faces=[];
    const project=(a,b,z)=>{
      const X=cos(yaw)*a+sin(yaw)*z, w=cos(yaw)*z-sin(yaw)*a;
      const Y=cos(pitch)*b-sin(pitch)*w, Z=sin(pitch)*b+cos(pitch)*w;
      const q=r*6/(6-Z);
      return [x+q*(X*cos(roll)-Y*sin(roll)),y+q*(Y*cos(roll)+X*sin(roll)),Z];
    };
    function face(points,paint,edge,weight=.012) {
      const vs=points.map(v=>project(...v));
      faces.push({z:vs.reduce((s,v)=>s+v[2],0)/vs.length,vs,paint,edge,weight});
    }
    function draw() {
      ctx.lineJoin='round';
      faces.sort((a,b)=>a.z-b.z);
      for(const f of faces) {
        path(ctx,f.vs.map(v=>v.slice(0,2)));
        ctx.fillStyle=f.paint;ctx.fill();
        if(f.edge){ctx.lineWidth=r*f.weight;ctx.strokeStyle=f.edge;ctx.stroke();}
      }
    }
    function solid(shape,pal,depth,faceted) {
      const ring=(scale,z)=>shape.map(([a,b])=>[a*scale,b*scale,z]);
      const outer=ring(1,depth), back=ring(1,-depth);
      const side=(i,j,from,to,color,edge)=>face([from[i],from[j],to[j],to[i]],color,edge,.013);
      // The broad face is inset, with a second polished bevel around the edge.
      for(let i=0;i<shape.length;i++) {
        const j=(i+1)%shape.length;
        side(i,j,back,outer,pal[3+(i%3)],ink);
      }
      for(const sign of [-1,1]) {
        const a=sign>0?outer:back, b=ring(.93,sign*(depth+.06)), d=ring(.81,sign*(depth+.066));
        for(let i=0;i<shape.length;i++){
          const j=(i+1)%shape.length;
          const light=cos(i*TAU/shape.length+yaw+.62);
          side(i,j,a,b,pal[light>.15?0:light>-.5?2:4],pal[4]);
          side(i,j,b,d,pal[light>.35?1:3],pal[2]);
          if(faceted) {
            const tip=[0,0,sign*(depth+.29)];
            const g=grad(ctx,x-r*.35,y-r*.9,x+r*.23,y+r*.89,[pal[i%2],pal[i%2+1],pal[i%2+2]]);
            face([d[i],d[j],tip],g,g,.01);
          }
        }
        if(!faceted)face(d,grad(ctx,x,y-r,x,y+r,[pal[0],pal[2],pal[4]]),pal[4]);
      }
    }
    function lathe(rows,pal) {
      const count=16;
      const rings=rows.map(([y,r])=>Array.from({length:count},(_,i)=>[r*sin(i*TAU/count),y,r*cos(i*TAU/count)]));
      for(let k=1;k<rings.length;k++) {
        const top=rings[k-1], base=rings[k];
        for(let i=0;i<count;i++) {
          const j=(i+1)%count, light=cos((i+.5)*TAU/count+yaw+.6);
          const shade=Math.max(0,Math.min(5,Math.round((1-light)*3)+(rows[k][2]||0)));
          const fill=pal[shade]; face([top[i],top[j],base[j],base[i]],fill,fill,.007);
        }
      }
      face(rings[0],pal[1]);face(rings.at(-1),pal[4]);
    }
    return {draw,face,solid,lathe,project};
  }

  function medallion(c,x,y,r,yaw,roll,blue,mini) {
    const m=model(c,x,y,r,yaw,-.13,roll);
    m.solid(blue?classic:spark,blue?ice:gold,.115,true);m.draw();
    if(!mini)glint(c,...m.project(-.14,-.38,.26).slice(0,2),r*.13,roll+.2);
  }
  function bottle(c,o,r,yaw,bob) {
    const pal=+o.mult>=5?rose:+o.mult>=3?violet:+o.mult>=2?ice:mint;
    const m=model(c,0,bob,r,yaw,.12,.1*sin(yaw));
    m.lathe([[-1,.19],[-.93,.22,1],[-.73,.19,2]],['#ffda82','#ee9950','#c56a30','#9f471f','#722034','#460833']);
    m.lathe([[-.72,.23],[-.5,.23,1],[-.34,.52],[-.12,.68,1],[.05,.74,2],[.4,.7,3],[.77,.5,3],[.91,.29,4]],['#f5ffff','#c2faff','#89d1ff','#5d83f6','#3c39b4','#281261']);
    m.lathe([[-.79,.27],[-.74,.34,1],[-.65,.34,1],[-.6,.24,2]],gold);
    m.lathe([[-.15,.69,1],[-.04,.74,2],[.23,.759,2],[.56,.66,3],[.78,.52,3],[.89,.32,4]],pal);
    m.lathe([[-.54,.26],[-.5,.34,1],[-.43,.37,2]],gold);m.draw();
    c.save();c.translate(0,bob);c.scale(r,r);
    c.beginPath();c.ellipse(0,-.14,.69,.072,0,0,TAU);c.fillStyle=pal[1];c.fill();
    c.beginPath();c.ellipse(-.43,-.2,.095,.23,.47,0,TAU);c.fillStyle='#fffd';c.fill();
    for(let i=0;i<5;i++){
      const v=(i*.215+performance.now()/2800)%1;
      c.beginPath();c.arc(.45*sin(i*4),.66-.72*v,.038*(1-v)+.014,0,TAU);c.fillStyle='#fff9';c.fill();
    }
    const a=cos(yaw);
    if(a>.16){c.scale(a,1);label(c,'×'+String(o.mult).replace('.',','),.26,String(o.mult).length>1 ? .37 : .5);}
    glint(c,.35,-.32,.19);c.restore();
  }
  function label(c,txt,y,size) {
    c.font='italic 1000 '+size+'px system-ui';c.lineJoin='round';c.lineWidth=.07;
    c.textAlign='center';c.textBaseline='middle';c.strokeStyle=ink;c.strokeText(txt,0,y);c.fillStyle='#fff';c.fillText(txt,0,y);
  }
  function token(c,k,r,yaw,bob) {
    const xp=k==='xp', pass=k==='manual', tilt=xp?-.1:-.21;
    const m=model(c,0,bob,r,yaw,.05,tilt);
    m.solid(xp?hex:coupon,xp?mint:pass?gold:rose,.10,false);
    if(!xp)for(let i=0;i<6;i++)m.face([[.5,-.4+i*.142,.18],[.53,-.4+i*.142,.18],[.53,-.32+i*.142,.18],[.5,-.32+i*.142,.18]],ink);
    m.draw();
    if(cos(yaw)>.2){
      c.save();c.translate(0,bob);c.rotate(tilt);c.scale(r*cos(yaw),r);
      if(!xp)c.translate(-.12,0);
      if(pass)label(c,'VIP',0,.47);
      else if(xp)label(c,'XP',.02,.58);
      else {path(c,classic.map(([a,b])=>[a*.33,b*.33]));c.fillStyle='#ffed87';c.fill();c.strokeStyle=ink;c.lineWidth=.035;c.stroke();}
      c.restore();
    }
  }
  function show(canvas,o,tier,still=false,thumb=false) {
    const c=canvas.getContext('2d'); if(!c)return;
    const px=thumb?160:Math.round(Math.min(960,Math.max(500,canvas.clientWidth*devicePixelRatio)));
    canvas.width=px;canvas.height=px;
    const k=o.k, starry=k==='blue'||k==='gold', blue=k==='blue';
    const start=performance.now();
    let last=-100;
    function frame(time) {
      if(!canvas.isConnected)return;
      if(!still)requestAnimationFrame(frame);
      if(time-last<24)return;
      last=time;
      const t=still?1.32:(time-start)/1000;
      const flight=Math.min(1,t/.66), pop=1-Math.pow(1-flight,3);
      const yaw=(1-pop)*TAU*(tier>1?1.75:1)+.38*sin(t*1.9+.38);
      const y=-65*4*flight*(1-flight)+Math.max(0,1.05-t)*Math.max(0,sin((t-.66)*15))*53*(flight===1?-1:0);
      const r=(thumb?135:107)*(.12+.88*pop)*(1+.25*sin(flight*Math.PI))*(1+.025*cos(t*3));
      const bob=y+sin(t*3.1)*5;
      c.setTransform(px/360,0,0,px/360,px/2,px/2);
      c.clearRect(-180,-180,360,360);
      if(!thumb){
        c.save();c.scale(1,.17);glow(c,0,735,100*pop,'#150932a6');c.restore();
        glow(c,0,bob,r*1.63,'#fffbbb');
        if(t<1 && !still){
          c.save();c.globalAlpha=1-t;
          for(let i=0;i<16+6*tier;i++) {
            const a=i*2.4,v=(i%5+9)*18*t;
            glint(c,v*cos(a),v*sin(a)+58*t*t,4+i%7,a+t);
          }
          c.restore();
        }
      }
      if(starry) {
        const offsets=blue?[[-.85,.56,.45],[.88,-.54,.41]]:[[-.91,.54,.49],[.86,-.59,.48]];
        if(!thumb)offsets.forEach(([x,v,s],i)=>{
          const u=Math.min(1,Math.max(0,(t-.15-i*.12)/.51));
          if(u)medallion(c,x*r*(1.12-.12*u),r*v-80*sin(u*Math.PI)+7*sin(t*3+2*i),r*s*u,yaw+(1-u)*7,x*.21+.13*cos(t*2),blue,true);
        });
        medallion(c,0,bob,r,yaw,-.14+.09*sin(t*2),blue,false);
      }else if(k==='potion')bottle(c,o,r,yaw,bob);
      else token(c,k,r*(k==='xp'?1:1.13),yaw,bob);
      if(!thumb)for(let i=0;i<6+tier*2;i++) {
        const a=i*2.4+t*.22, v=118+i%4*10;
        glint(c,cos(a)*v,sin(a)*v,2+Math.pow(Math.max(0,sin(i*2+t*3)),5)*12,a*.25);
      }
    }
    frame(start);
  }

  // The shareable image intentionally contains neither the private prize code nor a guest identifier.
  function certificate(prize,demo) {
    const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;
    const c=canvas.getContext('2d');
    c.fillStyle=grad(c,0,0,850,1320,['#070e38','#37207b','#15408a','#080d38']);c.fillRect(0,0,1080,1350);
    glow(c,540,470,510,'#ffc03597');
    for(let i=0;i<119;i++)glint(c,Math.abs(sin(i*4.08))*1080,Math.abs(sin(i*3.2))*1350,i%9+2,i);
    const foil=grad(c,0,40,1030,1330,gold.slice(0,4).concat(['#fff9c9','#ffa518']));
    for(const n of [42,60]){c.beginPath();c.roundRect(n,n,1080-n*2,1350-n*2,62);c.strokeStyle=foil;c.lineWidth=n===42?9:2;c.stroke();}
    function text(t,y,size,color='#fff') {
      c.textAlign='center';c.font='900 '+size+'px system-ui';c.fillStyle=color;
      c.fillText(t,540,y,900);
    }
    text('THEANDRAMEDA  ✦  UNIVERSE',163,38,'#ffec9b');
    text('ЗВЁЗДНАЯ ЁЛКА',251,71,foil);
    medallion(c,540,490,189,.25,-.1,false,false);
    medallion(c,338,580,65,-.2,.13,false,true);
    medallion(c,733,393,67,.3,.2,false,true);
    text(demo?'ДЕМО  •  ОБРАЗЕЦ':'ПРАЗДНИЧНЫЙ ВЫИГРЫШ',757,36,'#ffe799');
    text(prize.name,861,78);
    text('получает',925,35,'#c7e9ff');
    text(prize.label,1034,72,'#ffdf67');
    text(new Date(prize.at).toLocaleDateString('ru-RU'),1146,37);
    text(demo?'Тестовый приз не выдаётся':'Мой приз из космоса',1246,32,'#b3ddff');
    return canvas;
  }
  window.NYLoot={show,certificate};
})();
