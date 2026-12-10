(function(){
'use strict';
var D=JSON.parse(document.getElementById('data').textContent),I=D.items;
function $(s,r){return (r||document).querySelector(s);}
function $$(s,r){return Array.prototype.slice.call((r||document).querySelectorAll(s));}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e;}
function eur(c){return (c/100).toFixed(2).replace('.',',')+' €';}
var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
function store(k,v){try{if(v===undefined)return JSON.parse(localStorage.getItem(k));localStorage.setItem(k,JSON.stringify(v));}catch(e){return null;}}

/* ---------- splash ---------- */
var splash=$('#splash'),seen=false;try{seen=sessionStorage.getItem('jova-seen');}catch(e){}
function openMenu(){if(!splash||splash.classList.contains('gone'))return;splash.classList.add('gone');document.body.classList.remove('locked');try{sessionStorage.setItem('jova-seen','1');}catch(e){}setTimeout(function(){splash.remove();},1000);}
if(seen||reduce){splash.remove();document.body.classList.remove('locked');}else{splash.addEventListener('click',openMenu);setTimeout(openMenu,3600);}

/* ---------- language ---------- */
var LANGS=D.langs,lang=store('jova-lang'),nav=(navigator.language||'de').slice(0,2);if(LANGS.indexOf(lang)<0)lang=LANGS.indexOf(nav)>-1?nav:'de';
function L(k){return D.ui[k][lang]||D.ui[k].de;}
function nm(it){return (it.nl&&it.nl[lang])||it.n;}
var lmenu=$('#lang-menu'),lbtn=$('#lang');
function applyLang(){document.documentElement.lang=lang;$$('[data-de]').forEach(function(e){e.textContent=e.getAttribute('data-'+lang)||e.getAttribute('data-de');});
 $('#lang-cur').textContent=lang.toUpperCase();$$('button',lmenu).forEach(function(b){b.classList.toggle('on',b.getAttribute('data-l')===lang);});renderFavs();}
function langMenu(open){lmenu.hidden=!open;lbtn.setAttribute('aria-expanded',open?'true':'false');}
lbtn.addEventListener('click',function(ev){ev.stopPropagation();langMenu(lmenu.hidden);});
$$('button',lmenu).forEach(function(b){b.addEventListener('click',function(){lang=b.getAttribute('data-l');store('jova-lang',lang);applyLang();langMenu(false);});});
document.addEventListener('click',function(ev){if(!lmenu.hidden&&!ev.target.closest('.lang-wrap'))langMenu(false);});

/* ---------- favourites ---------- */
var favs=store('jova-favs')||{};Object.keys(favs).forEach(function(k){if(!I[k])delete favs[k];});
function count(){var n=0,t=0;Object.keys(favs).forEach(function(k){n+=favs[k];t+=favs[k]*I[k].p;});return {n:n,t:t};}
function burst(x,y){if(reduce)return;for(var i=0;i<10;i++){var s=el('i','spark'),a=Math.PI*2*i/10,d=26+Math.random()*26;s.style.left=x-4+'px';s.style.top=y-4+'px';if(i%2)s.style.background='#E2B04A';document.body.appendChild(s);
 s.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:'translate('+Math.cos(a)*d+'px,'+Math.sin(a)*d+'px) scale(0)',opacity:0}],{duration:520,easing:'cubic-bezier(.2,.8,.2,1)'}).onfinish=(function(n){return function(){n.remove();};})(s);}}
function toggleFav(id,from){if(favs[id])delete favs[id];else{favs[id]=1;if(from){var r=from.getBoundingClientRect();burst(r.left+r.width/2,r.top+r.height/2);}if(navigator.vibrate)navigator.vibrate(12);}
 store('jova-favs',favs);renderFavs(true);}
function renderFavs(bump){var c=count(),bar=$('#favbar');bar.hidden=c.n===0;$('#fav-n').textContent=c.n;$('#fav-total').textContent=eur(c.t);
 if(bump&&c.n){bar.classList.remove('bump');void bar.offsetWidth;bar.classList.add('bump');}
 $$('.dish').forEach(function(d){$('.heart',d).setAttribute('aria-pressed',favs[d.getAttribute('data-id')]?'true':'false');});
 var ul=$('#f-list');ul.textContent='';Object.keys(favs).forEach(function(id){var it=I[id],li=el('li'),im=el('img');im.src=it.img;im.alt='';li.appendChild(im);li.appendChild(el('b',null,nm(it)));li.appendChild(el('em',null,eur(it.p*favs[id])));
  var q=el('span','qty'),m=el('button',null,'−'),p=el('button',null,'+');m.type=p.type='button';m.setAttribute('aria-label',L('less'));p.setAttribute('aria-label',L('more'));
  m.onclick=function(){favs[id]--;if(favs[id]<1)delete favs[id];store('jova-favs',favs);renderFavs();if(!count().n)$('#favs').close();};p.onclick=function(){favs[id]=Math.min(20,favs[id]+1);store('jova-favs',favs);renderFavs();};
  q.appendChild(m);q.appendChild(el('span',null,String(favs[id])));q.appendChild(p);li.appendChild(q);ul.appendChild(li);});
 $('#f-total').textContent=eur(c.t);
 if(cur){var on=!!favs[cur];$('#d-fav').classList.toggle('on',on);$('#d-fav-t').textContent=on?L('saved'):L('save');}}
$('#favbar').addEventListener('click',function(){$('#favs').showModal();});
$('#f-clear').addEventListener('click',function(){favs={};store('jova-favs',favs);renderFavs();$('#favs').close();});

/* ---------- dish detail ---------- */
var cur=null,tilt=$('#d-tilt');
function openDish(id,fromImg){var it=I[id];cur=id;$('#d-img').src=it.img;$('#d-cat').textContent=(D.cats[it.cat][lang]||D.cats[it.cat].de)+(it.nr?' · Nr. '+it.nr:'');$('#d-name').textContent=nm(it);$('#d-text').textContent=it.d[lang]||it.d.de;
 $('#d-price').textContent=eur(it.p);var tg=$('#d-tags');tg.textContent='';it.tags.forEach(function(t,i){var s=el('span',null,D.tags[t][lang]||D.tags[t].de),src=$('.chip[data-tag="'+t+'"] svg');if(src)s.insertBefore(src.cloneNode(true),s.firstChild);s.style.animationDelay=(.25+i*.08)+'s';tg.appendChild(s);});
 var al=$('#d-al'),codes=(it.al.match(/\b[A-R]\b/g)||[]);al.hidden=!codes.length;al.textContent=codes.length?L('al')+codes.map(function(c){var a=D.alg[c];return c+(a?' – '+(a[lang]||a.de):'');}).join(', '):'';
 tilt.classList.toggle('still',it.cat==='bevande');tilt.classList.toggle('photo',!!it.photo);$('#d-steam').classList.toggle('on',!!it.warm);tilt.style.setProperty('--rx','0deg');tilt.style.setProperty('--ry','0deg');
 var dlg=$('#detail');dlg.showModal();renderFavs();
 if(fromImg&&!reduce&&tilt.animate){var a=fromImg.getBoundingClientRect(),b=tilt.getBoundingClientRect(),s=a.width/b.width,dx=a.left+a.width/2-(b.left+b.width/2),dy=a.top+a.height/2-(b.top+b.height/2);
  tilt.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+s+') rotate(-40deg)'},{transform:'translate(0,0) scale(1.06) rotate(6deg)',offset:.75},{transform:'none'}],{duration:620,easing:'cubic-bezier(.2,.8,.2,1)'});}}
$('#d-fav').addEventListener('click',function(){toggleFav(cur,this);});
var stage=$('#d-stage');
stage.addEventListener('pointermove',function(ev){var r=stage.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width-.5,y=(ev.clientY-r.top)/r.height-.5;tilt.style.setProperty('--ry',(x*36).toFixed(1)+'deg');tilt.style.setProperty('--rx',(-y*30).toFixed(1)+'deg');});
stage.addEventListener('pointerleave',function(){tilt.style.setProperty('--rx','0deg');tilt.style.setProperty('--ry','0deg');});
window.addEventListener('deviceorientation',function(ev){if(!$('#detail').open||ev.gamma==null)return;tilt.style.setProperty('--ry',Math.max(-22,Math.min(22,ev.gamma*.6)).toFixed(1)+'deg');tilt.style.setProperty('--rx',Math.max(-18,Math.min(18,(ev.beta-45)*-.4)).toFixed(1)+'deg');});
$$('.dish').forEach(function(d){var id=d.getAttribute('data-id');
 d.addEventListener('click',function(ev){if(ev.target.closest('.heart')){toggleFav(id,ev.target.closest('.heart'));return;}openDish(id,$('.dish-img',d));});
 d.addEventListener('keydown',function(ev){if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();openDish(id,$('.dish-img',d));}});});
$$('.feat').forEach(function(f){f.addEventListener('click',function(){openDish(f.getAttribute('data-id'),$('.feat-img',f));});});
$$('[data-close]').forEach(function(b){b.addEventListener('click',function(){b.closest('dialog').close();});});
$$('dialog').forEach(function(d){d.addEventListener('click',function(ev){if(ev.target===d)d.close();});});
$('#detail').addEventListener('close',function(){cur=null;});

/* ---------- reveal, scroll effects, category spy ---------- */
if('IntersectionObserver' in window){var io=new IntersectionObserver(function(es){es.forEach(function(en){if(en.isIntersecting){en.target.classList.add('in');io.unobserve(en.target);}});},{threshold:.12});$$('.dish').forEach(function(d){io.observe(d);});
 var bubs=$$('.bub'),bar=$('.cats-in');var spy=new IntersectionObserver(function(es){es.forEach(function(en){if(!en.isIntersecting)return;bubs.forEach(function(b){var on=b.getAttribute('data-cat')===en.target.id;b.classList.toggle('on',on);
  if(on)bar.scrollTo({left:b.offsetLeft-bar.clientWidth/2+b.clientWidth/2,behavior:reduce?'auto':'smooth'});});});},{rootMargin:'-35% 0px -55% 0px'});$$('.sec').forEach(function(s){spy.observe(s);});}
else{$$('.dish').forEach(function(d){d.classList.add('in');});}
var spins=$$('[data-spin]'),ghosts=$$('[data-par]'),tick=false;
function onScroll(){tick=false;if(reduce)return;var vh=innerHeight;
 spins.forEach(function(s){var r=s.getBoundingClientRect();if(r.bottom<-60||r.top>vh+60)return;s.style.transform='rotate('+((r.top+r.height/2-vh/2)*.09).toFixed(1)+'deg)';});
 ghosts.forEach(function(g){var r=g.parentNode.getBoundingClientRect();if(r.bottom<-200||r.top>vh+200)return;g.style.transform='translateX('+(-(vh-r.top)*.16).toFixed(1)+'px)';});}
addEventListener('scroll',function(){if(!tick){tick=true;requestAnimationFrame(onScroll);}},{passive:true});onScroll();

/* ---------- recommendations carousel ---------- */
var feats=$('#feats'),fcards=$$('.feat'),touched=false;
function cover(){var c=feats.getBoundingClientRect(),mid=c.left+c.width/2;fcards.forEach(function(f){var r=f.getBoundingClientRect(),d=(r.left+r.width/2-mid)/c.width,a=Math.min(1,Math.abs(d)*1.6);f.style.setProperty('--s',(1-a*.14).toFixed(3));f.style.setProperty('--r',(-d*26).toFixed(1)+'deg');});}
if(feats){feats.addEventListener('scroll',function(){requestAnimationFrame(cover);},{passive:true});cover();addEventListener('resize',cover);
 ['pointerdown','touchstart','wheel'].forEach(function(e){feats.addEventListener(e,function(){touched=true;},{passive:true});});
 if(!reduce&&fcards.length>1){var fi=0;setInterval(function(){if(touched||document.hidden||!document.body.contains(feats)||document.body.classList.contains('locked'))return;fi=(fi+1)%fcards.length;feats.scrollTo({left:fcards[fi].offsetLeft-(feats.clientWidth-fcards[fi].clientWidth)/2,behavior:'smooth'});},3200);}}

/* ---------- filters ---------- */
var active=[];
function applyFilter(){var any=false;$$('.sec').forEach(function(s){var n=0;$$('.dish',s).forEach(function(d){var t=d.getAttribute('data-tags').split(' '),ok=active.every(function(a){return t.indexOf(a)>-1||(a==='veg'&&t.indexOf('vegan')>-1);});d.classList.toggle('out',!ok);if(ok){n++;d.classList.add('in');}});s.hidden=!n;if(n)any=true;});
 $('#empty').hidden=any;$$('.bub').forEach(function(b){b.hidden=document.getElementById(b.getAttribute('data-cat')).hidden;});}
$$('.chip').forEach(function(c){c.addEventListener('click',function(){var t=c.getAttribute('data-tag'),i=active.indexOf(t);if(i<0)active.push(t);else active.splice(i,1);c.setAttribute('aria-pressed',i<0?'true':'false');applyFilter();});});

/* ---------- search ---------- */
var sbox=$('#search'),q=$('#q');
function results(){var s=q.value.trim().toLowerCase(),ul=$('#s-list');ul.textContent='';Object.keys(I).forEach(function(id,i){var it=I[id];if(s&&(it.nr+' '+it.n+' '+nm(it)+' '+it.d.de+' '+(it.d[lang]||'')).toLowerCase().indexOf(s)<0)return;
 var li=el('li'),im=el('img'),w=el('div');im.src=it.img;im.alt='';w.appendChild(el('b',null,nm(it)));w.appendChild(el('small',null,it.d[lang]||it.d.de));li.appendChild(im);li.appendChild(w);li.appendChild(el('em',null,eur(it.p)));
 li.style.animationDelay=Math.min(i,10)*25+'ms';li.addEventListener('click',function(){sbox.hidden=true;openDish(id,null);});ul.appendChild(li);});
 if(!ul.children.length)ul.appendChild(el('li',null,L('nothing')));}
$('#open-search').addEventListener('click',function(){sbox.hidden=false;q.value='';results();q.focus();});
$('#close-search').addEventListener('click',function(){sbox.hidden=true;});
q.addEventListener('input',results);
document.addEventListener('keydown',function(ev){if(ev.key==='Escape'&&!sbox.hidden)sbox.hidden=true;});

applyLang();
})();
