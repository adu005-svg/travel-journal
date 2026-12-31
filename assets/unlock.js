/* 密碼解鎖：行程資料以 AES-GCM 加密存在 data/trips.enc.js，
   解開後才動態載入 assets/app.js。密碼不會離開瀏覽器。 */
(function(){
"use strict";
var STORE="tj.pw.v1";
var app=document.getElementById("app");

function b64d(s){var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;}

function lockUI(){
  app.innerHTML=
   '<div class="lock"><div class="lockcard">'+
     '<div class="lockmark"><i></i><i></i><i></i></div>'+
     '<h1>行程集錦</h1>'+
     '<p class="lockhint">這份行程設了密碼，輸入後才看得到內容。</p>'+
     '<form id="lockform" autocomplete="on">'+
       '<input type="password" id="pw" placeholder="密碼" autocomplete="current-password" required>'+
       '<label class="lockremember"><input type="checkbox" id="remember" checked> 記住這台裝置</label>'+
       '<button type="submit" id="go">解鎖</button>'+
     '</form>'+
     '<div class="lockerr" id="err"></div>'+
   '</div></div>';
  document.getElementById("lockform").addEventListener("submit",function(e){
    e.preventDefault();
    var pw=document.getElementById("pw").value;
    if(!pw)return;
    tryUnlock(pw,document.getElementById("remember").checked);
  });
  var f=document.getElementById("pw");if(f)f.focus();
}
function say(msg,busy){
  var e=document.getElementById("err");if(e)e.textContent=msg||"";
  var b=document.getElementById("go");if(b){b.disabled=!!busy;b.textContent=busy?"解開中…":"解鎖";}
}
function decrypt(pw){
  var E=window.__ENC;
  if(!E)return Promise.reject(new Error("missing"));
  if(!window.crypto||!crypto.subtle)return Promise.reject(new Error("nocrypto"));
  var enc=new TextEncoder();
  return crypto.subtle.importKey("raw",enc.encode(pw),"PBKDF2",false,["deriveKey"])
    .then(function(base){
      return crypto.subtle.deriveKey(
        {name:"PBKDF2",salt:b64d(E.salt),iterations:E.iter,hash:"SHA-256"},
        base,{name:"AES-GCM",length:256},false,["decrypt"]);
    })
    .then(function(key){
      return crypto.subtle.decrypt({name:"AES-GCM",iv:b64d(E.iv)},key,b64d(E.ct));
    })
    .then(function(buf){return JSON.parse(new TextDecoder().decode(buf));});
}
function boot(trips){
  window.TRIPS=trips;
  app.innerHTML="";
  var s=document.createElement("script");
  s.src="assets/app.js?v=20261231a";
  s.onerror=function(){lockUI();say("程式載入失敗，請連上網路後重新整理。");};
  document.body.appendChild(s);
}
function tryUnlock(pw,remember,quiet){
  if(!quiet)say("",true);
  decrypt(pw).then(function(trips){
    if(remember){try{localStorage.setItem(STORE,pw);}catch(e){}}
    boot(trips);
  },function(err){
    if(err&&err.message==="nocrypto"){say("這個瀏覽器不支援解密（需要 https 或較新的瀏覽器）。");return;}
    if(err&&err.message==="missing"){say("找不到行程資料檔 data/trips.enc.js。");return;}
    try{localStorage.removeItem(STORE);}catch(e){}
    if(quiet){lockUI();say("密碼已變更，請重新輸入。");}
    else say("密碼不對，再試一次。",false);
  });
}

/* 離線快取；file:// 或不支援的瀏覽器會略過 */
if("serviceWorker" in navigator&&/^http/.test(location.protocol))navigator.serviceWorker.register("sw.js").catch(function(){});
lockUI();
var saved=null;try{saved=localStorage.getItem(STORE);}catch(e){}
if(saved)tryUnlock(saved,true,true);
})();
