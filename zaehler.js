/* Counts one opening of this page: no cookie, nothing stored on the device. Reloads and "back" do not count. */
(function(){
 var s=document.currentScript.getAttribute('data-s'),n=null;
 if(/[?&]intern\b/.test(location.search))return;
 try{n=performance.getEntriesByType('navigation')[0];}catch(e){}
 if(n&&(n.type==='reload'||n.type==='back_forward'))return;
 var u=(/\.github\.io$/.test(location.hostname)?'https://speiseklick.com/jovanotti/':new URL('.',document.currentScript.src).href)+'zaehler.ashx?s='+s;
 try{if(!navigator.sendBeacon||!navigator.sendBeacon(u))fetch(u,{method:'POST',mode:'no-cors',keepalive:true}).catch(function(){});}catch(e){}
})();
