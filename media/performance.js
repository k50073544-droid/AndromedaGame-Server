/* Local graphics preferences. */
(() => {
  'use strict';
  const root=document.documentElement;
  const byId=id=>document.getElementById(id);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const prefs=byId('quality'),video=byId('bg-video');
  const descriptions={
    eco:'Для слабых устройств: без видео, снега, движения планет и размытия.',
    balanced:'Лёгкий снег без сугробов, меньше свечения. Орбиты и видео включены.',
    high:'Полная графика. Пока открыто окно, фон замирает — так плавнее.',
    ultra:'Всё на максимум: космос, планеты и снег не замирают под окнами. Для мощных устройств.'
  };
  let mode='auto',suspended=false;
  try {mode=localStorage.getItem('cosmos_quality')||mode;}catch{}
  if(!['auto','ultra','high','balanced','eco'].includes(mode))mode='auto';

  function updateVideo(){
    if(!video)return;
    const pause=document.hidden||root.classList.contains('rf-paused')||root.dataset.quality==='eco';
    if(pause && !video.paused){suspended=true;video.pause();}
    if(!pause && suspended){
      suspended=false;
      if(video.style.display==='block'&&video.getAttribute('src'))video.play().catch(()=>{});
    }
  }
  function apply(){
    const low=reduced.matches || navigator.connection?.saveData ||
      (navigator.deviceMemory||8)<=2 || (navigator.hardwareConcurrency||8)<=2;
    /* «Ультра» = «Высокие» + живой фон под окнами */
    const ul=mode==='ultra',q=mode==='auto'?(low?'eco':'balanced'):ul?'high':mode;
    const changed=root.dataset.quality!==q||root.hasAttribute('data-ultra')!==ul;
    root.dataset.quality=q;root.toggleAttribute('data-ultra',ul);
    try{perfTick();}catch{}
    for(const b of prefs.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    prefs.querySelector('p').textContent=(mode==='auto'?(low?'Сейчас: низкие. ':'Сейчас: баланс. '):'')+descriptions[ul?'ultra':q];
    updateVideo();
    if(changed)window.dispatchEvent(new Event('qualitychange'));
  }
  prefs.addEventListener('click',e=>{
    const b=e.target.closest('button[data-mode]');if(!b)return;
    mode=b.dataset.mode;
    try{localStorage.setItem('cosmos_quality',mode);}catch{}
    apply();
  });
  document.addEventListener('visibilitychange',updateVideo);
  video?.addEventListener('play',updateVideo);
  new MutationObserver(updateVideo).observe(root,{attributes:true,attributeFilter:['class']});
  reduced.addEventListener('change',apply);
  navigator.connection?.addEventListener('change',apply);
  apply();
})();
