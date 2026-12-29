/* «Отель» вместе: комнаты, прямое соединение телефонов и запасные пути. Игра живёт в закрытой рамке и разговаривает с этим файлом сообщениями. */
(function(){'use strict';
const CLOSED={ok:false,message:'closed'};
function start(o){
  /* o: sb, frame, ice, send(msg) — сообщение в игру, guest() — id гостя, если человек без аккаунта */
  const sb=o.sb,pid=Math.random().toString(36).slice(2,8)+'-'+Date.now().toString(36).slice(-5);
  let hiT=0,room=0,sid=null,ch=null,chOk=false,beat=0,dead=false,uid=null,look=0,ask=0;
  const hidden=()=>typeof document!=='undefined'&&document.hidden;
  let pressure=0;
  function quota(q){
    if(!q)return;
    pressure=({warn:1,last:2,closing:3,closed:3})[q.st]||0;
    tell('quota',{q});
  }
  const peers=new Map();/* pid → {pc,r,u,open,init,ice:[],t,name,uid} */
  const tell=(ev,d)=>{if(!dead)o.send(Object.assign({type:'coop',ev},d||{}));};
  const rpc=async(fn,a)=>{let tm;try{const r=await Promise.race([(()=>{const g=o.guest&&o.guest();return g?sb.rpc('hotel_mp_guest',{p_guest:g,p_fn:fn,p_args:a||{}}):sb.rpc('hotel_mp_'+fn,a||{});})(),new Promise((_,j)=>{tm=setTimeout(()=>j(new Error('timeout')),12000);})]);clearTimeout(tm);if(r&&!r.error&&r.data)return r.data;return{ok:false,message:'net',detail:String(r&&r.error&&r.error.message||'')};}catch(e){clearTimeout(tm);return{ok:false,message:'net'};}};
  /* ---------- сигналинг и запасной канал ---------- */
  /* сколько прошло через сервер сайта: у него есть дневной и месячный предел */const US={m:0,b:0};
  const cast=(to,k,d)=>{if(!ch||!chOk)return false;try{ch.send({type:'broadcast',event:'c',payload:{f:pid,t:to,k,d}});const n=Math.max(1,peers.size);US.m+=1+n;US.b+=n*(160+(d&&d.d&&!d.extra?d.d.length:d?JSON.stringify(d).length:0));return true;}catch(e){return false;}};
  function openCh(s){closeCh();sid=s;ch=sb.channel('hotel-coop-'+s,{config:{broadcast:{self:false,ack:false}}});const me=ch;
    ch.on('broadcast',{event:'c'},m=>{if(ch===me)onCast(m&&m.payload);});
    ch.subscribe(st=>{if(ch!==me)return;if(st==='SUBSCRIBED'){chOk=true;cast('*','hi',0);/* что не ушло, пока канал открывался */for(const P of peers.values())if(!P.open)for(const q of P.sent.slice(-24))cast(P.id,'d',{o:pid,d:q[1]});}else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT'||st==='CLOSED')chOk=false;});}
  function closeCh(){clearTimeout(batchTimer);batchTimer=nextCast=0;pending.clear();if(ch){const c=ch;ch=null;chOk=false;try{sb.removeChannel(c);}catch(e){}}for(const p of[...peers.keys()])drop(p);sid=null;}
  function onCast(m){if(!m||m.f===pid||m.t!==pid&&m.t!=='*')return;const P=peers.get(m.f);
    if(m.k==='hi'){const q=peers.get(m.f);/* незнакомый: он только что вошёл, сразу сверяем состав, чтобы он увидел всех, выходя из лифта */if(!q){const n=Date.now();if(n-hiT>700){hiT=n;pulse();}return;}if(!q.open&&q.init&&Date.now()-q.t>5500){offer(q);}return;}
    if(m.k==='d'){
      if(!m.d||typeof m.d.d!=='string')return;
      rx(m.d.o||m.f,m.d.d);
      if(P&&(!m.d.o||m.d.o===m.f)&&Array.isArray(m.d.extra)){
        for(const entry of m.d.extra.slice(0,20)){
          if(Array.isArray(entry)&&(entry[0]==='*'||entry[0]===pid)&&typeof entry[1]==='string')rx(m.f,entry[1]);
        }
      }
      return;
    }
    if(!P)return;
    if(m.k==='offer')onOffer(P,m.d);else if(m.k==='answer')onAnswer(P,m.d);else if(m.k==='ice')for(const c of m.d)addIce(P,c);}
  /* ---------- прямые соединения: у каждой пары своё ---------- */
  function ensure(list){const live=new Set(list.map(m=>m.pid));for(const p of[...peers.keys()])if(!live.has(p))drop(p);
    for(const m of list){if(m.pid===pid)continue;let P=peers.get(m.pid);if(!P){P={id:m.pid,uid:m.uid,name:m.name,pc:null,r:null,u:null,open:false,init:pid>m.pid,ice:[],t:Date.now(),n:0,sent:[]};peers.set(m.pid,P);if(P.init)setTimeout(()=>{if(peers.get(P.id)===P&&!P.pc)offer(P);},500);}}}
  function wipe(P){vDrop(P);for(const k of['r','u'])if(P[k]){try{P[k].onopen=P[k].onclose=P[k].onmessage=null;P[k].close();}catch(e){}P[k]=null;}if(P.pc){const q=P.pc;P.pc=null;try{q.onicecandidate=q.ondatachannel=q.oniceconnectionstatechange=q.onconnectionstatechange=null;q.close();}catch(e){}}P.open=false;P.links=null;P.ice=[];}
  function drop(id){const P=peers.get(id);if(!P)return;wipe(P);peers.delete(id);links();tell('peer',{pid:id,on:false,gone:true});}
  function mkpc(P){wipe(P);P.t=Date.now();const pc=P.pc=new RTCPeerConnection({iceServers:o.ice||[]});let buf=[],tm=0;
    pc.onicecandidate=e=>{if(P.pc!==pc)return;if(e.candidate)buf.push(e.candidate.toJSON());clearTimeout(tm);tm=setTimeout(()=>{if(P.pc===pc&&buf.length)cast(P.id,'ice',buf.splice(0));},e.candidate?160:0);};
    pc.ondatachannel=e=>{if(P.pc===pc)wire(P,e.channel);};
    // При смене Wi-Fi каналы ещё могут быть открыты, хотя ICE уже потерял маршрут.
    pc.onconnectionstatechange=pc.oniceconnectionstatechange=()=>{
      if(P.pc!==pc)return;
      const s=pc.connectionState,i=pc.iceConnectionState;
      if(s==='failed'||s==='closed'||i==='failed'||i==='closed'){lost(P);return;}
      if(s==='disconnected'||i==='disconnected'){
        if(P.open){P.open=false;P.t=Date.now();links();tell('peer',{pid:P.id,on:false});}
      }else if(!P.open&&(s==='connected'||i==='connected'||i==='completed'))connected(P);
    };
    return pc;
  }
  function lost(P){const was=P.open;wipe(P);if(was){links();tell('peer',{pid:P.id,on:false});}P.t=Date.now();}
  function connected(P){
    if(P.open||!P.pc||P.pc.connectionState==='disconnected'||P.pc.iceConnectionState==='disconnected'||
       P.r?.readyState!=='open'||P.u?.readyState!=='open')return;
    P.open=true;P.n=0;links();tell('peer',{pid:P.id,on:true});
    const now=Date.now();
    for(const [t,msg] of P.sent)if(now-t<15000)raw(P,msg,true);
    setTimeout(()=>{if(peers.get(P.id)===P)vWant(P);},600);
  }
  function wire(P,c){
    const k=c.label==='u'?'u':'r';P[k]=c;
    c.onmessage=e=>onData(P,e.data);
    c.onopen=()=>connected(P);
    c.onclose=()=>{if(P[k]===c)lost(P);};
    if(c.readyState==='open')connected(P);
  }
  async function offer(P){try{P.n++;const pc=mkpc(P);wire(P,pc.createDataChannel('r',{ordered:true}));wire(P,pc.createDataChannel('u',{ordered:false,maxRetransmits:0}));const d=await pc.createOffer();await pc.setLocalDescription(d);if(P.pc===pc)cast(P.id,'offer',{s:pc.localDescription.sdp});}catch(e){}}
  async function onOffer(P,d){try{if(P.init)return;const pc=mkpc(P);await pc.setRemoteDescription({type:'offer',sdp:d.s});const a=await pc.createAnswer();await pc.setLocalDescription(a);if(P.pc!==pc)return;cast(P.id,'answer',{s:pc.localDescription.sdp});flush(P);}catch(e){}}
  async function onAnswer(P,d){try{if(!P.pc||P.pc.signalingState!=='have-local-offer')return;await P.pc.setRemoteDescription({type:'answer',sdp:d.s});flush(P);}catch(e){}}
  function addIce(P,c){if(P.pc&&P.pc.remoteDescription&&P.pc.remoteDescription.type)P.pc.addIceCandidate(c).catch(()=>{});else P.ice.push(c);}
  function flush(P){for(const c of P.ice.splice(0))if(P.pc)P.pc.addIceCandidate(c).catch(()=>{});}
  /* ---------- данные ---------- */
  const raw=(P,s,rel)=>{const c=rel?P.r:P.u;if(!c||c.readyState!=='open')return false;if(!rel&&c.bufferedAmount>4096)return true;try{c.send(s);return true;}catch(e){return false;}};
  // Через третьего игрока можно посылать снимки только если у него
  // действительно есть открытый канал до нужного адресата.
  function links(){
    const ids=[];
    for(const P of peers.values())if(P.open)ids.push(P.id);
    const msg='~'+JSON.stringify({k:'links',ids});
    for(const P of peers.values())if(P.open)raw(P,msg,true);
  }
  function onData(P,s){if(typeof s!=='string')return;if(s[0]==='~'){try{const m=JSON.parse(s.slice(1));if(m.k==='links'&&Array.isArray(m.ids))P.links=m.ids.slice(0,3);else vSig(P,m);}catch(e){}return;}if(s[0]==='>'){/* просьба передать дальше: >кому|от кого|надёжно|данные */const a=s.indexOf('|'),b=s.indexOf('|',a+1),c=s.indexOf('|',b+1),to=s.slice(1,a),from=s.slice(a+1,b),rel=s.slice(b+1,c)==='1',d=s.slice(c+1);if(to===pid)rx(from,d);else{const Q=peers.get(to);if(Q&&Q.open&&raw(Q,s,rel))return;if(Q&&rel)cast(to,'d',{o:from,d});}return;}
    rx(P.id,s);}
  /* важные сообщения пронумерованы: после обрыва их можно послать ещё раз и другой дорогой, повтор получатель отбросит */
  let num=0;const seen=new Map();
  function fresh(from,s){if(s[0]!=='!')return s;const i=s.indexOf('|'),n=+s.slice(1,i);let q=seen.get(from);if(!q)seen.set(from,q=new Set());if(q.has(n))return null;q.add(n);if(q.size>900){let k=0;for(const v of q){q.delete(v);if(++k>300)break;}}return s.slice(i+1);}
  const rx=(from,s)=>{const d=fresh(from,s);if(d!=null)tell('rx',{from,d});};
  // Резервный канал: одно окно на комнату, сохраняем последний снимок
  // каждого типа. Пакеты монстров больше не вытесняют позицию и пинг.
  const pending=new Map();
  let batchTimer=0,nextCast=0;
  // Бюджет только для запасного пути. Прямые каналы и важные действия не ждут.
  function gapMs(){
    const base=V.eco?820:400;
    return Math.max(base,hidden()?1100:0,[0,680,950,1400][pressure]);
  }
  const hasRoute=P=>P.open||Array.from(peers.values()).some(q=>q.open&&q.links?.includes(P.id));
  function needed(to){
    if(to==='*'){for(const P of peers.values())if(!hasRoute(P))return true;return false;}
    const P=peers.get(to);return !!P&&!hasRoute(P);
  }
  function flushBatch(){
    batchTimer=0;
    if(dead||!chOk||!room){pending.clear();return;}
    const now=Date.now(),gap=gapMs();
    const batch=[];
    for(const [key,q] of pending){
      if(now-q.at>gap*2||!needed(q.to)){pending.delete(key);continue;}
      batch.push(q);
    }
    if(!batch.length)return;
    const first=batch.find(q=>q.to==='*'&&q.k==='s')||batch.find(q=>q.to==='*')||batch[0];
    const out={d:first.d}; // d понимают и старые версии игры
    pending.delete(first.key);
    for(const q of batch){
      if(q!==first&&(first.to==='*'||first.to===q.to)){
        (out.extra||(out.extra=[])).push([q.to===first.to?'*':q.to,q.d]);
        pending.delete(q.key);
      }
    }
    cast(first.to,'d',out);
    nextCast=Math.max(now,nextCast)+gap;
    if(pending.size)batchTimer=setTimeout(flushBatch,nextCast-now);
  }
  function reserve(to,d){
    if(!chOk)return;
    const match=/^\{"e":"(\w+)"/.exec(d),k=match?match[1]:'s',key=to+'|'+k,now=Date.now();
    if(!pending.has(key)&&pending.size>=20)return;
    pending.set(key,{to,d,k,key,at:now});
    // С проверкой связи уходит и вся очередь игры. Разрешаем занять часть
    // следующего окна, не увеличивая среднюю частоту рассылки.
    const early=k==='pi'||k==='po',wait=nextCast-now-(early?gapMs()*.35:0);
    // В одном цикле приходят координаты, состояние и пинг. Даём им попасть
    // в один пакет даже после простоя, не откладывая первый на целое окно.
    if(!batchTimer||early){
      clearTimeout(batchTimer);
      batchTimer=setTimeout(flushBatch,Math.max(8,wait));
    }
  }
  function all(d,rel,to){
    const now=Date.now();
    let fallback=null;
    for(const P of peers.values()){
      if(to&&P.id!==to)continue;
      if(rel){P.sent=P.sent.filter(q=>now-q[0]<15000).slice(-300);P.sent.push([now,d]);}
      if(P.open&&raw(P,d,rel))continue;
      let sent=false;
      for(const q of peers.values()){
        if(q!==P&&q.open&&q.links&&q.links.includes(P.id)){
          sent=raw(q,'>'+P.id+'|'+pid+'|'+(rel?1:0)+'|'+d,rel);
          if(sent)break;
        }
      }
      if(sent)continue;
      fallback=fallback?'*':P.id;
    }
    // Подписчики и так получают каждый broadcast. Повторять его для каждого
    // адресата нельзя даже для надёжных общих событий. Личные остаются адресными.
    if(!fallback)return;
    if(rel)cast(fallback,'d',{d});
    else reserve(fallback,d);
  }
  /* ---------- голос ----------
     Отдельное соединение на каждую пару: если звук оборвётся, игра этого не заметит. Договариваемся по уже открытому прямому каналу, сервер сайта в этом не участвует. */
  const V={mode:0,eco:0,vol:.8,mute:new Set(),mic:null,asking:0,talk:0,ctx:null,head:0,rt:0,gain:{},lvl:{},err:'',tm:0};
  const vNote=(P,m)=>raw(P,'~'+JSON.stringify(m),1);
  const vRate=()=>V.eco?14000:34000;
  const vSdp=t=>t.replace(/a=fmtp:(\d+) ([^\r\n]*useinbandfec=1[^\r\n]*)/g,(_,n,q)=>'a=fmtp:'+n+' '+q.replace(/;?(maxaveragebitrate|usedtx|stereo)=\d+/g,'')+';usedtx=1;stereo=0;maxaveragebitrate='+vRate());
  function vTune(P){const sn=P.v&&P.v.sn;if(!sn||!sn.getParameters)return;try{const p=sn.getParameters();if(!p.encodings||!p.encodings.length)p.encodings=[{}];p.encodings[0].maxBitrate=vRate();sn.setParameters(p).catch(()=>{});}catch(e){}}
  function vCtx(){if(!V.ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;try{V.ctx=new C();}catch(e){return null;}}if(V.ctx.state==='suspended')V.ctx.resume().catch(()=>{});return V.ctx;}
  function vDrop(P){const v=P.v;if(!v)return;P.v=null;try{v.pc.onicecandidate=v.pc.ontrack=v.pc.onconnectionstatechange=null;v.pc.close();}catch(e){}if(v.el){try{v.el.pause();v.el.srcObject=null;v.el.remove();}catch(e){}}for(const k of['src','gn','an'])if(v[k])try{v[k].disconnect();}catch(e){}if(V.lvl[P.id]){delete V.lvl[P.id];vTell();}}
  function vNew(P){vDrop(P);const pc=new RTCPeerConnection({iceServers:o.ice||[]}),v=P.v={pc,ice:[],t:Date.now(),sn:null};
    pc.onicecandidate=e=>{if(P.v===v&&e.candidate)vNote(P,{k:'i',c:e.candidate.toJSON()});};
    pc.onconnectionstatechange=()=>{if(P.v===v&&pc.connectionState==='failed'){vDrop(P);P.vt=Date.now();}};
    pc.ontrack=e=>{if(P.v!==v)return;const st=e.streams[0]||new MediaStream([e.track]);const el=v.el=document.createElement('audio');el.autoplay=true;el.playsInline=true;el.srcObject=st;el.style.display='none';document.body.appendChild(el);const c=vCtx();if(c&&c.createMediaStreamSource){el.muted=true;try{v.src=c.createMediaStreamSource(st);v.gn=c.createGain();v.an=c.createAnalyser();v.an.fftSize=512;v.gn.gain.value=vGain(P.id);v.src.connect(v.an);v.src.connect(v.gn);v.gn.connect(c.destination);}catch(x){el.muted=false;v.gn=null;}}el.play().catch(()=>{});vLevels();};return v;}
  /* звонит тот, у кого номер больше: оба сразу не столкнутся */
  async function vWant(P){if(!V.mode||!P.open||P.v)return;if(!P.init){vNote(P,{k:'?'});return;}try{const v=vNew(P),tr=v.pc.addTransceiver('audio',{direction:'sendrecv'});v.sn=tr.sender;if(V.mic)v.sn.replaceTrack(V.mic).catch(()=>{});const d=await v.pc.createOffer();d.sdp=vSdp(d.sdp);await v.pc.setLocalDescription(d);if(P.v===v)vNote(P,{k:'o',s:d.sdp});}catch(e){vDrop(P);}}
  async function vSig(P,m){if(m.k==='?'){if(V.mode&&P.init&&(!P.v||Date.now()-P.v.t>9000))vWant0(P);return;}if(m.k==='x'){vDrop(P);return;}
    if(m.k==='o'){if(!V.mode){vNote(P,{k:'x'});return;}try{const v=vNew(P);await v.pc.setRemoteDescription({type:'offer',sdp:m.s});const tr=v.pc.getTransceivers()[0];if(tr){tr.direction='sendrecv';v.sn=tr.sender;if(V.mic)v.sn.replaceTrack(V.mic).catch(()=>{});}const a=await v.pc.createAnswer();a.sdp=vSdp(a.sdp);await v.pc.setLocalDescription(a);if(P.v!==v)return;vNote(P,{k:'a',s:a.sdp});vFlush(v);vTune(P);}catch(e){vDrop(P);}return;}
    const v=P.v;if(!v)return;if(m.k==='a'){try{await v.pc.setRemoteDescription({type:'answer',sdp:m.s});vFlush(v);vTune(P);}catch(e){vDrop(P);}return;}
    if(m.k==='i'){if(v.pc.remoteDescription&&v.pc.remoteDescription.type)v.pc.addIceCandidate(m.c).catch(()=>{});else v.ice.push(m.c);}}
  const vWant0=P=>{vDrop(P);vWant(P);},vFlush=v=>{for(const c of v.ice.splice(0))v.pc.addIceCandidate(c).catch(()=>{});};
  const vGain=id=>V.mute.has(id)?0:Math.max(0,Math.min(1.4,V.vol*1.4*(V.gain[id]==null?1:V.gain[id])));
  function vApply(){for(const P of peers.values()){const v=P.v;if(!v)continue;const g=vGain(P.id);if(v.gn&&V.ctx)v.gn.gain.setTargetAtTime(g,V.ctx.currentTime,.08);else if(v.el){v.el.volume=Math.min(1,g);v.el.muted=g<=0;}}}
  /* микрофон спрашиваем только тогда, когда человек сам захотел говорить */
  async function vMic(){if(V.mic&&V.mic.readyState==='live')return true;if(V.asking)return false;V.asking=1;vTell();try{if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia)throw{name:'none'};const st=await navigator.mediaDevices.getUserMedia({audio:V.head?{echoCancellation:false,noiseSuppression:true,autoGainControl:true,channelCount:1}:{echoCancellation:true,noiseSuppression:true,autoGainControl:true,channelCount:1},video:false});V.asking=0;if(dead||!V.mode||!room||!V.talk){st.getTracks().forEach(t=>t.stop());vRoute();vTell();return false;}V.mic=st.getAudioTracks()[0];V.err='';V.mic.enabled=!!V.talk;vRoute();V.mic.onended=()=>{V.mic=null;vTell();};for(const P of peers.values())if(P.v&&P.v.sn){P.v.sn.replaceTrack(V.mic).catch(()=>{});vTune(P);}const c=vCtx();if(c){try{V.ms=c.createMediaStreamSource(new MediaStream([V.mic]));V.ma=c.createAnalyser();V.ma.fftSize=512;V.ms.connect(V.ma);}catch(e){}}vLevels();vTell();return true;}
    catch(e){V.asking=0;V.talk=0;const n=e&&e.name;V.err=n==='NotAllowedError'||n==='SecurityError'?'Браузер не дал микрофон. Разреши его для сайта в настройках браузера':n==='NotFoundError'?'Микрофон не найден':'Микрофон не включился: '+(n||'занят другой программой');vTell();return false;}}
  /* микрофон выключили: через двадцать секунд отпускаем его совсем, и телефон возвращает игре обычный звук вместо «звонка» */
  function vRel(){if(V.talk||!V.mic)return;try{V.mic.onended=null;V.mic.stop();}catch(e){}V.mic=null;if(V.ms)try{V.ms.disconnect();}catch(e){}V.ms=V.ma=null;delete V.lvl.me;for(const P of peers.values())if(P.v&&P.v.sn)P.v.sn.replaceTrack(null).catch(()=>{});vRoute();vTell();}
  /* айфон: пока говорим — громкий динамик, а не трубка у уха */
  function vRoute(){try{if(navigator.audioSession)navigator.audioSession.type=V.mic?'play-and-record':'auto';}catch(e){}}
  function vStop(){clearTimeout(V.rt);V.talk=0;if(V.mic){try{V.mic.stop();}catch(e){}V.mic=null;}if(V.ms)try{V.ms.disconnect();}catch(e){}V.ms=V.ma=null;V.lvl={};clearInterval(V.tm);V.tm=0;vRoute();}
  const vTell=()=>tell('voice',{mic:!!V.mic,ask:!!V.asking,talk:!!(V.mic&&V.mic.enabled),me:!!V.lvl.me,who:Object.keys(V.lvl).filter(k=>k!=='me'&&V.lvl[k]),links:[...peers.values()].filter(P=>P.v&&P.v.pc.connectionState==='connected').length,err:V.err});
  /* кто сейчас говорит: смотрим громкость восемь раз в секунду и сообщаем игре только перемены */
  function vLevels(){if(V.tm)return;const buf=new Uint8Array(512),hot={};V.tm=setInterval(()=>{let ch0=false;const one=(id,an)=>{if(!an)return;an.getByteTimeDomainData(buf);let s=0;for(let i=0;i<512;i+=2){const q=(buf[i]-128)/128;s+=q*q;}const on=Math.sqrt(s/256)>.022;if(on)hot[id]=Date.now();const v=Date.now()-(hot[id]||0)<420;if(!!V.lvl[id]!==v){if(v)V.lvl[id]=1;else delete V.lvl[id];ch0=true;}};for(const P of peers.values())if(P.v)one(P.id,P.v.an);if(V.ma)one('me',V.mic&&V.mic.enabled?V.ma:null);if(V.lvl.me&&!(V.mic&&V.mic.enabled)){delete V.lvl.me;ch0=true;}if(ch0)vTell();},125);}
  function vMode(d){const was=V.mode;V.mode=room?d.mode|0:0;const eco=d.eco?1:0,ch0=eco!==V.eco,hd=d.head?1:0;V.eco=eco;if(hd!==V.head){V.head=hd;if(V.mic){const t=V.talk;V.talk=0;vRel();V.talk=t;if(t)vMic();}}if(d.vol!=null)V.vol=d.vol;if(d.mute)V.mute=new Set(d.mute);if(!V.mode){for(const P of peers.values()){if(P.v)vNote(P,{k:'x'});vDrop(P);}vStop();V.err='';if(was)vTell();return;}
    vCtx();if(ch0)for(const P of peers.values())vTune(P);if(V.mic)V.mic.enabled=!!V.talk;for(const P of peers.values())if(P.open&&!P.v)vWant(P);vApply();vTell();}
  const vCare=setInterval(()=>{if(!V.mode||!room)return;for(const P of peers.values()){if(!P.open)continue;const v=P.v;if(!v){if(Date.now()-(P.vt||0)>7000){P.vt=Date.now();vWant(P);}}else if(v.pc.connectionState!=='connected'&&Date.now()-v.t>16000){vDrop(P);P.vt=Date.now();}}},3000);
  /* раз в 2,5 с смотрим, кому ещё надо дозвониться */
  const care=setInterval(()=>{if(!room||!sid)return;for(const P of peers.values()){if(P.open)continue;const age=Date.now()-P.t;if(P.init&&!hidden()&&chOk&&age>(P.n<2?14000:P.n<3?30000:60000))offer(P);else if(!P.init&&age>12000&&P.pc){wipe(P);P.t=Date.now();}}},2500);
  /* ---------- комната ---------- */
  function apply(r){if(r)quota(r.quota);if(!r||!r.rooms)return;tell('rooms',{rooms:r.rooms});if(!room)return;const R=r.rooms.find(q=>q.id===room);
    if(!R||R.mine==null){const was=ask?'denied':'out';quit();tell('left',{why:was});return;}
    if(R.mine==='ask'){ask=1;return;}ask=0;run=R.state==='run'?1:0;privateRoom=!!R.private;if(R.sid&&R.sid!==sid)openCh(R.sid);ensure(R.crew||[]);tell('crew',{room,crew:R.crew,host:R.host,private:R.private,cfg:R.cfg,asks:R.asks,state:R.state,me:pid,uid});}
  let run=0,privateRoom=false,session=0,inBeat=false,again=false,joining=false;
  let watching=false,poll=0,listing=false;
  function quit(){
    ++session;room=ask=run=0;privateRoom=false;again=false;
    clearTimeout(beat);beat=0;closeCh();V.mode=0;vStop();
  }
  // Сервер удаляет участника через 40 с. Оставляем время на повтор даже
  // при таймауте RPC (12 с). После стука частота возвращается к обычной.
  function scheduleBeat(delay){
    clearTimeout(beat);
    const interval=ask?3000:(run||hidden())?15000:privateRoom?5500:9000;
    if(!dead&&room)beat=setTimeout(()=>pulse(true),delay??interval);
  }
  async function pulse(timer=false){
    if(!room||dead)return;
    if(inBeat){if(!timer)again=true;return;}
    inBeat=true;clearTimeout(beat);
    const id=session,um=US.m,ub=US.b;
    const r=await rpc('beat',{p_room:room,p_ch:o.charNow||null,p_m:um,p_b:ub});
    inBeat=false;
    if(r.ok){US.m-=um;US.b-=ub;}
    if(dead||!room)return;
    if(id!==session){scheduleBeat(500);return;}
    if(r.message==='limit'){quota(r.quota||{st:'closed'});quit();tell('left',{why:'limit'});return;}
    if(r.ok)apply(r);
    else if(r.message==='out'||r.message==='closed'){
      const a=ask;quit();tell('left',{why:r.message==='closed'?'closed':a?'denied':'out'});return;
    }else tell('net',{bad:true});
    scheduleBeat(again?450:r.ok?undefined:2200);again=false;
  }
  function canList(){return watching&&!dead&&!joining&&!room&&!hidden();}
  async function listRooms(){
    clearTimeout(poll);
    if(!canList()||listing)return;
    listing=true;
    const id=session,r=await rpc('list');
    listing=false;
    if(!canList())return;
    if(session===id)apply(r);
    poll=setTimeout(listRooms,pressure?20000:10000);
  }
  function watch(on){
    if(watching===on)return;
    watching=on;clearTimeout(poll);
    if(on)listRooms();
  }
  function visibility(){if(!hidden()&&watching)listRooms();else clearTimeout(poll);}
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',visibility);
  async function on(d){if(dead)return;const id=d.id;const back=(r,x)=>tell('re',Object.assign({id,op:d.op},r,x||{}));
    if(d.op==='tx'){if(d.r)d.d='!'+(++num)+'|'+d.d;all(d.d,d.r,d.to);return;}
    /* рисунки вещей: отдельный файл, чтобы обычный отель не тяжелел */
    if(d.op==='art'){try{const r=await fetch('media/hotel-coop-art.bin?v=1');if(r.ok)tell('art',{buf:await r.arrayBuffer()});}catch(e){}return;}
    if(d.op==='voice'){vMode(d);return;}
    if(d.op==='ptt'){V.talk=d.on?1:0;clearTimeout(V.rt);if(d.on){vCtx();if(!V.mic&&V.mode)vMic();}else V.rt=setTimeout(vRel,20000);if(V.mic)V.mic.enabled=!!V.talk;vTell();return;}
    if(d.op==='vpos'){V.gain=d.g||{};vApply();return;}
    if(d.op==='hello'){const r=await rpc('hello');if(r.ok)uid=r.uid;quota(r.quota);back(r,{pid});return;}
    if(d.op==='watch'){watch(!!d.on&&!room);return;}
    if(d.op==='join'){
      if(!window.RTCPeerConnection){back({ok:false,message:'nortc'});return;}
      if(joining||room){back({ok:false,message:'busy'});return;}
      joining=true;clearTimeout(poll);
      const id=++session,r=await rpc('join',{p_room:d.room,p_pid:pid,p_private:!!d.private});
      joining=false;
      if(dead||id!==session){if(r.ok&&!room)rpc('leave');return;}
      back(r);
      if(r.ok){
        watch(false);room=d.room;ask=r.status==='ask'?1:0;
        apply(r);scheduleBeat();
      }else{quota(r.quota);if(canList())poll=setTimeout(listRooms,10000);}
      return;
    }
    if(d.op==='pulse'){pulse();return;}
    if(d.op==='char'){o.charNow=d.ch;pulse();return;}
    if(d.op==='leave'){quit();const id=session,r=await rpc('leave');back(r);if(session===id)tell('left',{why:'self'});return;}
    if(d.op==='host'){const id=session,r=await rpc('host',{p_room:room,p_act:d.act,p_user:d.user||null,p_val:d.val||null});back(r);if(dead||session!==id)return;if(r.ok)apply(r);cast('*','hi',0);return;}
    if(d.op==='buy'){back(await rpc('buy',{p_item:String(d.item||'')}));return;}
    if(d.op==='look'){back(await rpc('look',{p_look:d.look||{}}));return;}
    if(d.op==='quest'){back(await rpc('quest',{p_quest:String(d.q||''),p_n:d.n|0}));return;}
    if(d.op==='stat'){rpc('stat',{p_best:d.best|0,p_saves:d.saves|0});return;}}
  const bye=()=>{if(room){try{rpc('leave');}catch(e){}}};addEventListener('pagehide',bye);
  return{on,stop(){if(dead)return;bye();quit();dead=true;clearInterval(care);clearInterval(vCare);watch(false);if(typeof document!=='undefined')document.removeEventListener('visibilitychange',visibility);if(V.ctx)try{V.ctx.close();}catch(e){}removeEventListener('pagehide',bye);},_peers:peers,_v:V,pid};}
window.HOTELCOOP={start};
})();
