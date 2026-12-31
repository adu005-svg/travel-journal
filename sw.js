/* 離線快取。改了網站程式就把 V 換掉，index.html 和 assets/unlock.js 的 ?v= 要一起改成同一個值。
   只換 data/trips.enc.js 不必改這裡：每次連線都會先問伺服器有沒有新版。 */
"use strict";
var V="20261231a";
/* 同一個 github.io 網域下的其他專案共用快取空間，所以名稱加前綴，清理時也只清自己的 */
var PRE="travel-journal-",SHELL=PRE+"shell-"+V,FONTS=PRE+"fonts-v1";
var WAIT=4000,SLOW_WAIT=500,slowUntil=0;
var FILES=["./","manifest.webmanifest","assets/style.css","assets/unlock.js","assets/app.js",
  "assets/icons/apple-touch-icon.png","assets/icons/icon-192.png","assets/icons/icon-512.png",
  "assets/vendor/leaflet/leaflet.css","assets/vendor/leaflet/leaflet.js",
  "assets/vendor/leaflet/images/layers.png","assets/vendor/leaflet/images/layers-2x.png",
  "assets/vendor/leaflet/images/marker-icon.png","assets/vendor/leaflet/images/marker-icon-2x.png",
  "assets/vendor/leaflet/images/marker-shadow.png",
  "assets/vendor/html2pdf/html2pdf.bundle.min.js","data/trips.enc.js"];
var SCOPE=self.registration.scope;

/* 快取的鍵去掉查詢字串：每個檔案只留最新一份，版本號不同也能退回（等同 ignoreSearch） */
function key(url){
  var u=new URL(url,SCOPE);
  return (u.origin+u.pathname).replace(/\/index\.html$/,"/");
}

/* 伺服器給的是「可以用 10 分鐘」；瀏覽器分頁的記憶體快取會照這個直接沿用舊檔，連 service worker 都不問，
   所以交出去和存起來的回應都改標 no-cache */
function noStale(r){
  var h=new Headers(r.headers);h.set("cache-control","no-cache");
  return new Response(r.body,{status:r.status,statusText:r.statusText,headers:h});
}

self.addEventListener("install",function(e){
  e.waitUntil(caches.open(SHELL).then(function(c){
    return Promise.all(FILES.map(function(f){
      return fetch(new URL(f,SCOPE).href+"?v="+V,{cache:"reload"}).then(function(r){
        if(!r.ok)throw new Error(f+" "+r.status);
        return c.put(key(f),noStale(r));
      });
    }));
  }).then(function(){return self.skipWaiting();}));
});

self.addEventListener("activate",function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){return k.indexOf(PRE)===0&&k!==SHELL&&k!==FONTS;})
      .map(function(k){return caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});

function timeout(ms){return new Promise(function(ok){setTimeout(ok,ms);});}

/* 先連網，逾時或失敗才用快取；逾時後連線仍會在背景完成並更新快取 */
function networkFirst(e){
  var k=key(e.request.url);
  /* no-cache＝向伺服器確認有沒有新版，不直接用瀏覽器自己的 10 分鐘快取 */
  var net=fetch(e.request.url,{cache:"no-cache",credentials:"same-origin"}).then(function(r){
    if(r.redirected&&e.request.mode==="navigate")return Response.redirect(r.url);
    if(!r.ok||r.redirected)return r;
    r=noStale(r);
    var copy=r.clone();
    return caches.open(SHELL).then(function(c){
      /* 不等寫入完成才回應；存不進去也不影響這次瀏覽 */
      e.waitUntil(c.put(k,copy).catch(function(){}));
      return r;
    },function(){return r;});
  });
  e.waitUntil(net.catch(function(){}));
  return caches.open(SHELL).then(function(c){return c.match(k);}).then(function(hit){
    if(!hit)return net;
    /* 剛逾時過就別讓後面每個檔案都再等 4 秒 */
    var ms=Date.now()<slowUntil?SLOW_WAIT:WAIT;
    return Promise.race([
      net.then(function(r){return r.status<400?r:hit;},function(){return hit;}),
      timeout(ms).then(function(){return null;})
    ]).then(function(r){
      if(r)return r;
      slowUntil=Date.now()+30000;
      return hit;
    });
  });
}

/* Google Fonts：有快取就立刻用；樣式表在背景更新，字型檔網址本身帶版本，不必更新 */
function fonts(e,isCss){
  return caches.open(FONTS).then(function(c){
    return c.match(e.request.url).then(function(hit){
      if(hit&&!isCss)return hit;
      var net=fetch(e.request.url,{mode:"cors",credentials:"omit"}).then(function(r){
        if(r.ok)e.waitUntil(c.put(e.request.url,r.clone()).catch(function(){}));
        return r;
      });
      e.waitUntil(net.catch(function(){}));
      /* 字型樣式表會擋住畫面，網路很慢時放棄，用系統字型 */
      return hit||Promise.race([net,timeout(WAIT).then(function(){return Response.error();})]);
    });
  });
}

self.addEventListener("fetch",function(e){
  if(e.request.method!=="GET")return;
  var u=new URL(e.request.url);
  if(u.href.indexOf(SCOPE)===0)e.respondWith(networkFirst(e));
  else if(u.origin==="https://fonts.googleapis.com")e.respondWith(fonts(e,true));
  else if(u.origin==="https://fonts.gstatic.com")e.respondWith(fonts(e,false));
  /* 其他（地圖圖磚等）不攔截、不快取 */
});
