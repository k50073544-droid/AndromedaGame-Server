/* «Отель» вместе: комнаты, прямое соединение телефонов и запасные пути. Игра живёт в закрытой рамке и разговаривает с этим файлом сообщениями. */
(function(){'use strict';
const CLOSED={ok:false,message:'closed'};
function start(o){
  /* o: sb, frame, ice, send(msg) — сообщение в игру */
  const sb=o.sb,pid=Math.random().toString(36).slice(2,8)+'-'+Date.now().toString(36).slice(-5);
  let room=0,sid=null,ch=null,chOk=false,beat=0,dead=false,uid=null,look=0,ask=0;
  const peers=new Map();/* pid → {pc,r,u,open,init,ice:[],t,name,uid} */
  const tell=(ev,d)=>{if(!dead)o.send(Object.assign({type:'coop',ev},d||{}));};
  const rpc=async(fn,a)=>{let tm;try{const r=await Promise.race([sb.rpc('hotel_mp_'+fn,a||{}),new Promise((_,j)=>{tm=setTimeout(()=>j(new Error('timeout')),12000);})]);clearTimeout(tm);if(r&&!r.error&&r.data)return r.data;return{ok:false,message:'net',detail:String(r&&r.error&&r.error.message||'')};}catch(e){clearTimeout(tm);return{ok:false,message:'net'};}};
  /* ---------- сигналинг и запасной канал ---------- */
  const cast=(to,k,d)=>{if(!ch||!chOk)return false;try{ch.send({type:'broadcast',event:'c',payload:{f:pid,t:to,k,d}});return true;}catch(e){return false;}};
  function openCh(s){closeCh();sid=s;ch=sb.channel('hotel-coop-'+s,{config:{broadcast:{self:false,ack:false}}});const me=ch;
    ch.on('broadcast',{event:'c'},m=>{if(ch===me)onCast(m&&m.payload);});
    ch.subscribe(st=>{if(ch!==me)return;if(st==='SUBSCRIBED'){chOk=true;cast('*','hi',0);}else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT'||st==='CLOSED')chOk=false;});}
  function closeCh(){if(ch){const c=ch;ch=null;chOk=false;try{sb.removeChannel(c);}catch(e){}}for(const p of[...peers.keys()])drop(p);sid=null;}
  function onCast(m){if(!m||m.f===pid||m.t!==pid&&m.t!=='*')return;const P=peers.get(m.f);
    if(m.k==='hi'){const q=peers.get(m.f);if(q&&!q.open&&q.init&&Date.now()-q.t>2500){offer(q);}return;}
    if(m.k==='d'){if(m.d&&typeof m.d.d==='string')rx(m.d.o||m.f,m.d.d);return;}
    if(!P)return;
    if(m.k==='offer')onOffer(P,m.d);else if(m.k==='answer')onAnswer(P,m.d);else if(m.k==='ice')for(const c of m.d)addIce(P,c);}
  /* ---------- прямые соединения: у каждой пары своё ---------- */
  function ensure(list){const live=new Set(list.map(m=>m.pid));for(const p of[...peers.keys()])if(!live.has(p))drop(p);
    for(const m of list){if(m.pid===pid)continue;let P=peers.get(m.pid);if(!P){P={id:m.pid,uid:m.uid,name:m.name,pc:null,r:null,u:null,open:false,init:pid>m.pid,ice:[],t:Date.now(),n:0,sent:[],ot:0};peers.set(m.pid,P);if(P.init)setTimeout(()=>{if(peers.get(P.id)===P&&!P.pc)offer(P);},500);}}}
  function wipe(P){for(const k of['r','u'])if(P[k]){try{P[k].onopen=P[k].onclose=P[k].onmessage=null;P[k].close();}catch(e){}P[k]=null;}if(P.pc){const q=P.pc;P.pc=null;try{q.onicecandidate=q.ondatachannel=q.onconnectionstatechange=null;q.close();}catch(e){}}P.open=false;P.ice=[];}
  function drop(id){const P=peers.get(id);if(!P)return;wipe(P);peers.delete(id);tell('peer',{pid:id,on:false,gone:true});}
  function mkpc(P){wipe(P);P.t=Date.now();const pc=P.pc=new RTCPeerConnection({iceServers:o.ice||[]});let buf=[],tm=0;
    pc.onicecandidate=e=>{if(P.pc!==pc)return;if(e.candidate)buf.push(e.candidate.toJSON());clearTimeout(tm);tm=setTimeout(()=>{if(buf.length)cast(P.id,'ice',buf.splice(0));},e.candidate?160:0);};
    pc.ondatachannel=e=>{if(P.pc===pc)wire(P,e.channel);};
    pc.onconnectionstatechange=()=>{if(P.pc!==pc)return;const s=pc.connectionState;if(s==='failed'||s==='closed'){lost(P);}};return pc;}
  function lost(P){const was=P.open;wipe(P);if(was)tell('peer',{pid:P.id,on:false});P.t=Date.now();}
  function wire(P,c){const k=c.label==='u'?'u':'r';P[k]=c;c.onmessage=e=>onData(P,e.data);c.onopen=()=>{if(P.r&&P.r.readyState==='open'&&P.u&&P.u.readyState==='open'&&!P.open){P.open=true;P.n=0;tell('peer',{pid:P.id,on:true});const q=P.sent.slice();for(const m of q)raw(P,m[1],1);}};c.onclose=()=>{if(P[k]===c)lost(P);};if(c.readyState==='open')c.onopen();}
  async function offer(P){try{P.n++;const pc=mkpc(P);wire(P,pc.createDataChannel('r',{ordered:true}));wire(P,pc.createDataChannel('u',{ordered:false,maxRetransmits:0}));const d=await pc.createOffer();await pc.setLocalDescription(d);if(P.pc===pc)cast(P.id,'offer',{s:pc.localDescription.sdp});}catch(e){}}
  async function onOffer(P,d){try{if(P.init)return;const pc=mkpc(P);await pc.setRemoteDescription({type:'offer',sdp:d.s});const a=await pc.createAnswer();await pc.setLocalDescription(a);if(P.pc!==pc)return;cast(P.id,'answer',{s:pc.localDescription.sdp});flush(P);}catch(e){}}
  async function onAnswer(P,d){try{if(!P.pc||P.pc.signalingState!=='have-local-offer')return;await P.pc.setRemoteDescription({type:'answer',sdp:d.s});flush(P);}catch(e){}}
  function addIce(P,c){if(P.pc&&P.pc.remoteDescription&&P.pc.remoteDescription.type)P.pc.addIceCandidate(c).catch(()=>{});else P.ice.push(c);}
  function flush(P){for(const c of P.ice.splice(0))if(P.pc)P.pc.addIceCandidate(c).catch(()=>{});}
  /* ---------- данные ---------- */
  const raw=(P,s,rel)=>{const c=rel?P.r:P.u;if(!c||c.readyState!=='open')return false;if(!rel&&c.bufferedAmount>24000)return true;try{c.send(s);return true;}catch(e){return false;}};
  function onData(P,s){if(typeof s!=='string')return;if(s[0]==='>'){/* просьба передать дальше: >кому|от кого|надёжно|данные */const a=s.indexOf('|'),b=s.indexOf('|',a+1),c=s.indexOf('|',b+1),to=s.slice(1,a),from=s.slice(a+1,b),rel=s.slice(b+1,c)==='1',d=s.slice(c+1);if(to===pid)rx(from,d);else{const Q=peers.get(to);if(Q&&Q.open)raw(Q,s,rel);else if(rel)cast(to,'d',{o:from,d});}return;}
    rx(P.id,s);}
  /* важные сообщения пронумерованы: после обрыва их можно послать ещё раз и другой дорогой, повтор получатель отбросит */
  let num=0;const seen=new Map();
  function fresh(from,s){if(s[0]!=='!')return s;const i=s.indexOf('|'),n=+s.slice(1,i);let q=seen.get(from);if(!q)seen.set(from,q=new Set());if(q.has(n))return null;q.add(n);if(q.size>900){let k=0;for(const v of q){q.delete(v);if(++k>300)break;}}return s.slice(i+1);}
  const rx=(from,s)=>{const d=fresh(from,s);if(d!=null)tell('rx',{from,d});};
  function sendTo(P,d,rel){const n=Date.now();
    if(rel){P.sent=P.sent.filter(q=>n-q[0]<15000).slice(-300);P.sent.push([n,d]);}
    if(P.open&&raw(P,d,rel))return;
    /* напрямую не вышло: через третьего игрока, а если и его нет — через сервер сайта, но реже */
    let Q=null;for(const q of peers.values())if(q!==P&&q.open){Q=q;break;}
    if(rel){if(Q)raw(Q,'>'+P.id+'|'+pid+'|1|'+d,1);else cast(P.id,'d',{o:pid,d});return;}
    if(Q&&n-P.t>2500){raw(Q,'>'+P.id+'|'+pid+'|0|'+d,0);return;}
    if(n-P.t>5000&&n-P.ot>220){P.ot=n;cast(P.id,'d',{o:pid,d});}}
  /* раз в 2,5 с смотрим, кому ещё надо дозвониться */
  const care=setInterval(()=>{if(!room||!sid)return;for(const P of peers.values()){if(P.open)continue;const age=Date.now()-P.t;if(P.init&&age>(P.n<4?9000:25000))offer(P);else if(!P.init&&age>12000&&P.pc){wipe(P);P.t=Date.now();}}},2500);
  /* ---------- комната ---------- */
  function apply(r){if(!r||!r.rooms)return;tell('rooms',{rooms:r.rooms});if(!room)return;const R=r.rooms.find(q=>q.id===room);
    if(!R||R.mine==null){const was=ask?'denied':'out';quit();tell('left',{why:was});return;}
    if(R.mine==='ask'){ask=1;return;}ask=0;if(R.sid&&R.sid!==sid)openCh(R.sid);ensure(R.crew||[]);tell('crew',{room,crew:R.crew,host:R.host,private:R.private,cfg:R.cfg,asks:R.asks,state:R.state,me:pid,uid});}
  function quit(){room=0;ask=0;clearInterval(beat);beat=0;closeCh();}
  async function pulse(){if(!room)return;const r=await rpc('beat',{p_room:room,p_ch:o.charNow||null});if(!room)return;if(r.ok)apply(r);else if(r.message==='out'||r.message==='closed'){const a=ask;quit();tell('left',{why:r.message==='closed'?'closed':a?'denied':'out'});}else tell('net',{bad:true});}
  let poll=0;
  async function on(d){if(dead)return;const id=d.id;const back=(r,x)=>tell('re',Object.assign({id,op:d.op},r,x||{}));
    if(d.op==='tx'){if(d.r)d.d='!'+(++num)+'|'+d.d;if(d.to){const P=peers.get(d.to);if(P)sendTo(P,d.d,d.r);}else for(const P of peers.values())sendTo(P,d.d,d.r);return;}
    if(d.op==='hello'){const r=await rpc('hello');if(r.ok)uid=r.uid;back(r,{pid});return;}
    if(d.op==='watch'){clearInterval(poll);poll=0;if(d.on){const f=async()=>{const r=await rpc('list');if(poll&&!room)apply(r);};poll=setInterval(f,3500);f();}return;}
    if(d.op==='join'){if(!window.RTCPeerConnection){back({ok:false,message:'nortc'});return;}const r=await rpc('join',{p_room:d.room,p_pid:pid,p_private:!!d.private});back(r);if(r.ok){room=d.room;ask=r.status==='ask'?1:0;clearInterval(beat);beat=setInterval(pulse,ask?3000:4500);apply(r);}return;}
    if(d.op==='pulse'){pulse();return;}
    if(d.op==='char'){o.charNow=d.ch;pulse();return;}
    if(d.op==='leave'){const r=await rpc('leave');quit();back(r);tell('left',{why:'self'});return;}
    if(d.op==='host'){const r=await rpc('host',{p_room:room,p_act:d.act,p_user:d.user||null,p_val:d.val||null});back(r);if(r.ok)apply(r);cast('*','hi',0);return;}
    if(d.op==='buy'){back(await rpc('buy',{p_item:String(d.item||'')}));return;}
    if(d.op==='look'){back(await rpc('look',{p_look:d.look||{}}));return;}
    if(d.op==='quest'){back(await rpc('quest',{p_quest:String(d.q||''),p_n:d.n|0}));return;}
    if(d.op==='stat'){rpc('stat',{p_best:d.best|0,p_saves:d.saves|0});return;}}
  const bye=()=>{if(room){try{rpc('leave');}catch(e){}}};addEventListener('pagehide',bye);
  return{on,stop(){if(dead)return;bye();quit();dead=true;clearInterval(care);clearInterval(poll);removeEventListener('pagehide',bye);},_peers:peers,pid};}
window.HOTELCOOP={start};
})();
