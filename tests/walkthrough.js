/* 走查：用自編的假行程和假密碼，在 390px 手機尺寸實際操作網站。
   執行：NODE_PATH=$(npm root -g) node tests/walkthrough.js
   截圖預設存 /tmp/tj/shots，可用環境變數 SHOTS 改位置。不會讀 data/trips.enc.js。 */
"use strict";
const fs=require("fs"),http=require("http"),path=require("path"),{webcrypto:wc}=require("crypto");
const {chromium}=require("playwright");
const ROOT=path.resolve(__dirname,".."),SHOTS=process.env.SHOTS||"/tmp/tj/shots",PW="fake-password-123",BASE="/travel-journal/";
fs.mkdirSync(SHOTS,{recursive:true});

/* ---------- 假資料：時間固定在 2030-03-01（五），首爾測試 3/11 出發 ---------- */
const NOW=new Date("2030-03-01T10:00:00+09:00");
const common={pax:2,tags:["測試"],highlight:"假資料",cities:"測試市",flight:{airline:"測試航空",out:"Day 1　10:00 A → 13:00 B",back:"Day 2　14:00 B → 16:00 A",price:"—"},
  tickets:[],transport:[],utils:[["通用",["測試"]]],budget:{hotelPerNight:1000,fx:40}};
const SEOUL=Object.assign({},common,{slug:"seoul-test",country:"韓國",countryCode:"KR",region:"首爾",title:"首爾測試",start:"2030-03-11",end:"2030-03-12",
  hotel:"測試飯店",hotelPlace:{name:"測試飯店",ko:"테스트호텔",addr:"서울특별시 테스트구 가짜로 1",ll:[37.56,126.98],llOk:true},
  airportPlace:{name:"測試機場",ko:"테스트공항",ll:[37.46,126.44],llOk:true},alerts:{holiday:["2030-03-12","2030-03-13","測試連假"]},
  spots:[
    {name:"漁港市場（本館）",area:"甲區",day:1,hrs:"全天",desc:"測試",ll:[37.57,126.97],ko:"테스트 어항&시장",llOk:true,blog:{title:"壞連結",url:"javascript:alert(1)"},addr:"서울특별시 테스트구 어항로 2"},
    {name:"只有韓文名公園",area:"乙區",day:2,hrs:"全天",desc:"測試",ko:"테스트공원",ll:[37.55,126.95],blog:{title:"好連結",url:"https://example.com/blog"}},
    {name:"什麼都沒有塔",area:"乙區",day:2,hrs:"全天",desc:"測試"}],
  food:[{name:"藍鯨咖啡（二店）",alias:["Blue Whale"],area:"甲區",day:1,rate:4,note:"測試",ll:[37.58,126.96],ko:"파란고래커피",llOk:true},
    {name:"藍鯨",area:"甲區",day:1,rate:3,note:"測試"}],
  days:[{day:1,icon:"🎈",theme:"第一天",tips:[{type:"info",title:"提醒",text:"舊的提醒文字"}],items:[
      ["09:00","早餐：藍鯨咖啡（漁港市場旁）"],["10:00","到 Blue Whale 外帶，再走去漁港市場"],["11:00","只有韓文名公園散步"],["12:00","什麼都沒有塔"],
      ["13:00","漁港市場集合搭車",false,{name:"專車站牌",ko:"전세버스 정류장",ll:[37.5,127],llOk:true}],["14:00","自由活動"]]},
    {day:2,icon:"🎈",theme:"第二天",items:[["09:00","搭車去車站"]]}],
  prep:[{id:"a",title:"固定期限的事",due:"2030-03-05",opens:"2030-02-20",url:"https://example.com/a"},{id:"b",title:"逾期的事",daysBefore:12,note:"備註"},
    {id:"c",title:"還不能辦的事",daysBefore:1,opens:"2030-03-08",url:"javascript:alert(1)"},{id:"d",title:"沒期限的事"}]});
const old=(slug,o)=>Object.assign({},common,{slug,hotel:"舊飯店",region:"舊地區",title:slug,spots:[{name:"舊景點",area:"甲",day:1,hrs:"—",desc:"—",ll:[37.5,127]}],
  food:[{name:"舊餐廳",area:"甲",day:1,rate:3,note:"—"}],days:[{day:1,icon:"🎈",theme:"一",items:[["09:00","舊景點"],["12:00","舊餐廳"]]},{day:2,icon:"🎈",theme:"二",items:[]}]},o);
const TRIPS=[SEOUL,old("old-kr",{country:"韓國",countryCode:"KR",start:"2030-04-01",end:"2030-04-02"}),
  old("old-jp",{country:"日本",countryCode:"JP",start:"2030-05-01",end:"2030-05-02",spots:[{name:"舊景點",ko:"옛날",area:"甲",day:1,hrs:"—",desc:"—",ll:[35,135]}]}),
  old("live",{country:"日本",countryCode:"JP",start:"2030-02-28",end:"2030-03-02"}),old("past",{country:"日本",start:"2029-01-01",end:"2029-01-02"})];

async function key(pw,salt,iter,use){
  const b=await wc.subtle.importKey("raw",Buffer.from(pw),"PBKDF2",false,["deriveKey"]);
  return wc.subtle.deriveKey({name:"PBKDF2",salt,iterations:iter,hash:"SHA-256"},b,{name:"AES-GCM",length:256},false,[use]);
}
async function encFile(trips,pw){
  const salt=wc.getRandomValues(new Uint8Array(16)),iv=wc.getRandomValues(new Uint8Array(12)),b=x=>Buffer.from(x).toString("base64");
  const ct=await wc.subtle.encrypt({name:"AES-GCM",iv},await key(pw,salt,1000,"encrypt"),Buffer.from(JSON.stringify(trips)));
  return "window.__ENC="+JSON.stringify({v:1,iter:1000,salt:b(salt),iv:b(iv),ct:b(ct)})+";\n";
}
async function decFile(text,pw){
  const E=JSON.parse(text.match(/window\.__ENC=(\{.*\});/)[1]),d=s=>Buffer.from(s,"base64");
  return JSON.parse(Buffer.from(await wc.subtle.decrypt({name:"AES-GCM",iv:d(E.iv)},await key(pw,d(E.salt),E.iter,"decrypt"),d(E.ct))).toString());
}

/* ---------- 伺服器：掛在子路徑，可切換斷線、變慢、換資料檔、換 sw 版本 ---------- */
const S={noCacheOff:false,down:false,delay:0,enc:"",ver:null,hits:[]};
const MIME={".html":"text/html",".js":"text/javascript",".css":"text/css",".png":"image/png",".webmanifest":"application/manifest+json"};
const server=http.createServer((q,r)=>{
  if(S.down){q.socket.destroy();return;}
  const u=new URL(q.url,"http://x");S.hits.push(u.pathname);
  const go=()=>{
    if(!u.pathname.startsWith(BASE)){r.writeHead(404);r.end();return;}
    const f=u.pathname.slice(BASE.length)||"index.html",full=path.join(ROOT,f);
    let body;
    if(f==="data/trips.enc.js")body=S.enc;
    else if(full.startsWith(ROOT+path.sep)&&fs.existsSync(full)&&fs.statSync(full).isFile())body=fs.readFileSync(full);
    else{r.writeHead(404);r.end();return;}
    if(f==="sw.js"&&S.ver)body=String(body).replace(/var V="[^"]+"/,'var V="'+S.ver+'"');
    if(f==="sw.js"&&S.noCacheOff)body=String(body).replace(/cache:"no-cache",/,"");
    /* 和 GitHub Pages 一樣給 10 分鐘快取，才測得到「新的加密檔會不會被瀏覽器快取擋住」 */
    r.writeHead(200,{"content-type":MIME[path.extname(f)]||"application/octet-stream","cache-control":"max-age=600"});r.end(body);
  };
  S.delay?setTimeout(go,S.delay):go();
});

/* PDF 每頁是一張 JPEG：取出來算深色像素的比例，空白頁會接近 0 */
async function inks(p,file){
  const s=fs.readFileSync(file).toString("latin1"),out=[],re=/\/Subtype \/Image[\s\S]*?\/Length (\d+)[\s\S]*?stream\r?\n/g;let m;
  while((m=re.exec(s))){
    const u="data:image/jpeg;base64,"+Buffer.from(s.substr(re.lastIndex,+m[1]),"latin1").toString("base64");
    out.push(await p.evaluate(async u=>{const i=new Image();i.src=u;await i.decode();const c=document.createElement("canvas");c.width=i.width;c.height=i.height;
      const x=c.getContext("2d");x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let k=0;for(let j=0;j<d.length;j+=4)if(d[j]+d[j+1]+d[j+2]<380)k++;return k/(d.length/4);},u));
    re.lastIndex+=+m[1];
  }
  return out;
}
let bad=0,n=0;
function ok(name,cond,extra){n++;if(!cond)bad++;console.log((cond?"  ok   ":"  FAIL ")+name+(cond||extra===undefined?"":"  → "+JSON.stringify(extra)));}
const UA={ios:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  android:"Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36"};

(async()=>{
  S.enc=await encFile(TRIPS,PW);
  await new Promise(k=>server.listen(0,"127.0.0.1",k));
  const ORIGIN="http://localhost:"+server.address().port,URL0=ORIGIN+BASE;
  /* 外部網址一律解析失敗。不用 route 擋，因為 route 會順便關掉瀏覽器的 HTTP 快取，測不到檔案更新 */
  const b=await chromium.launch({args:["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost"]}),errs=[];
  async function ctx(o){
    const c=await b.newContext(Object.assign({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,timezoneId:"Asia/Seoul",locale:"zh-TW",acceptDownloads:true},o));
    await c.clock.setFixedTime(NOW);
    return c;
  }
  async function open(c,hash,pw){
    const p=await c.newPage();p.on("pageerror",e=>errs.push(e.message));
    await p.goto(URL0+(hash||""));
    if(pw!==null){await p.fill("#pw",PW);await p.click("#go");await p.waitForSelector(".tcard,.cover");}
    return p;
  }
  const shot=(p,f,o)=>p.screenshot(Object.assign({path:path.join(SHOTS,f+".png")},o));
  const hrefs=(p,sel)=>p.$$eval(sel,a=>a.map(x=>x.getAttribute("href")));

  console.log("A 導航（iPhone）");
  let c=await ctx({userAgent:UA.ios}),p=await open(c,"#/trip/seoul-test");
  await p.click("#bTravel");
  const stops=await p.$$eval(".tv-stop",l=>l.map(s=>({to:(s.querySelector(".tv-to")||{}).innerText,b:[...s.querySelectorAll(".nbtn")].map(x=>x.innerText),h:[...s.querySelectorAll("a.nbtn")].map(x=>x.getAttribute("href"))})));
  ok("同一句有咖啡店和漁港，帶去最早出現的咖啡店（同位置取最長）",stops[0].to==="🧭 藍鯨咖啡",stops[0]);
  ok("alias 也比對得到",stops[1].to==="🧭 藍鯨咖啡",stops[1]);
  const app="appname="+encodeURIComponent(URL0);
  ok("iOS Naver 連結",stops[0].h[0]==="nmap://route/public?dlat=37.58&dlng=126.96&dname="+encodeURIComponent("파란고래커피")+"&"+app,stops[0].h);
  ok("Google 用韓文名搜尋",stops[0].h[1].endsWith("query="+encodeURIComponent("파란고래커피")),stops[0].h);
  ok("座標沒核對、有韓文名 → Naver 搜尋",stops[2].h[0]==="nmap://search?query="+encodeURIComponent("테스트공원")+"&"+app,stops[2]);
  ok("都沒有 → 只留 Google",stops[3].b.join()==="Google 地圖",stops[3]);
  ok("第 4 個元素優先於文字比對",stops[4].to==="🧭 專車站牌"&&stops[4].h[0].includes("dlat=37.5&dlng=127&"),stops[4]);
  ok("比對不到就沒有導航按鈕",stops[5].b.length===0,stops[5]);
  const q=await p.$$eval(".tv-place",l=>l.map(x=>[...x.querySelectorAll(".nbtn")].map(y=>y.innerText).join()));
  ok("飯店、機場都有 Naver／Google／給司機看",q.length===2&&q.every(x=>x==="Naver 導航,Google 地圖,🚕 給司機看"),q);
  await shot(p,"A1-travel");
  await p.click(".tv-stop .naver");
  await p.waitForTimeout(700);ok("1.5 秒內不提示",!(await p.isVisible("#naverHint")));
  await p.waitForTimeout(1200);
  ok("沒開起來會提示並給 App Store 連結",await p.isVisible("#naverHint")&&(await p.innerText("#naverHint")).includes("沒有打開？請先安裝 Naver 地圖")&&(await p.getAttribute("#naverHint a","href")).endsWith("id311867728"));
  ok("沒有自動跳走",p.url()===URL0+"#/trip/seoul-test",p.url());
  await shot(p,"A2-naver-hint");await p.click("#naverHint button");
  await p.click(".tv-stop .naver");
  await p.evaluate(()=>window.dispatchEvent(new Event("pagehide")));await p.waitForTimeout(1700);
  ok("App 有打開（頁面被切走）就不提示",!(await p.isVisible("#naverHint")));

  const drv=".tv-place [data-driver]";
  await p.click(drv);
  ok("給司機看：韓文名＋地址",(await p.innerText(".drv-ko"))==="테스트호텔"&&(await p.innerText(".drv-addr")).includes("가짜로 1"));
  ok("焦點移到關閉鈕",await p.evaluate(()=>document.activeElement.id==="drvClose"));
  await p.keyboard.press("Shift+Tab");ok("Tab 不會跑出視窗",await p.evaluate(()=>document.activeElement.id==="drvCopy"));
  await shot(p,"A3-driver");
  await c.grantPermissions(["clipboard-read","clipboard-write"]);await p.click("#drvCopy");
  await p.waitForFunction(()=>document.getElementById("toast").textContent==="已複製");
  ok("複製韓文名和地址",(await p.evaluate(()=>navigator.clipboard.readText()))==="테스트호텔\n서울특별시 테스트구 가짜로 1");
  await p.keyboard.press("Escape");await p.waitForTimeout(200);
  ok("Esc 只關司機畫面、留在旅行模式、焦點回原按鈕",!(await p.isVisible("#driver"))&&await p.isVisible("#travel")&&await p.evaluate(()=>document.activeElement.hasAttribute("data-driver")));
  await p.click(drv);await p.goBack();
  ok("返回鍵關掉司機畫面、仍在行程頁",!(await p.isVisible("#driver"))&&await p.isVisible("#travel")&&p.url().endsWith("#/trip/seoul-test"));
  await p.click(drv);await p.click("#drvClose");await p.waitForTimeout(200);
  ok("用按鈕關掉後，瀏覽紀錄退回原本那一筆",await p.evaluate(()=>history.state===null));await p.click("#tvClose");
  const card=await p.$eval("#spot-0",x=>[...x.querySelectorAll(".nbtn")].map(y=>y.innerText).join());
  ok("景點卡按鈕",card==="Naver 導航,Google 地圖,🚕 給司機看",card);
  ok("美食表按鈕",(await p.$$eval("#food-0 .nbtn",a=>a.map(y=>y.innerText).join()))==="Naver 導航,Google 地圖,🚕 給司機看");
  ok("特殊字元有編碼",(await hrefs(p,"#spot-0 .naver"))[0].includes("%26"));
  await p.locator("#spot-0").scrollIntoViewIfNeeded();await shot(p,"A4-spot");
  await p.locator("#map").scrollIntoViewIfNeeded();await p.waitForTimeout(300);
  await p.evaluate(()=>document.querySelector("#map .leaflet-marker-icon").click());
  await p.waitForSelector("#map .leaflet-popup .naver");
  ok("地圖彈窗按鈕",(await p.$$eval("#map .leaflet-popup .nbtn",a=>a.length))===3);
  await p.waitForTimeout(900);await p.locator("#map").scrollIntoViewIfNeeded();await p.waitForTimeout(500);await shot(p,"A5-popup");
  await p.evaluate(()=>document.querySelector("#map .leaflet-popup [data-driver]").click());
  ok("地圖彈窗裡的「給司機看」打得開",await p.isVisible("#driver"));await p.keyboard.press("Escape");
  ok("沒座標的景點不會弄壞地圖",(await p.$$("#map .leaflet-marker-icon")).length===2);
  ok("遊記連結只接受 http/https",(await hrefs(p,".bloglink")).join()==="https://example.com/blog");
  const long="가".repeat(120),longA="A1".repeat(150);
  await p.evaluate(([k,a])=>{const x=document.querySelector("#spot-0 [data-driver]");x.setAttribute("data-driver",JSON.stringify({name:a,ko:k,addr:a}));x.click();},[long,longA]);
  ok("給司機看：超長無空格字串不蓋住關閉鈕、不橫向溢出",await p.evaluate(()=>{const b=document.getElementById("drvClose"),r=b.getBoundingClientRect(),m=document.querySelector(".drv-main");
    return r.left>=0&&r.right<=innerWidth&&r.top>=0&&document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)===b&&m.scrollWidth<=m.clientWidth&&m.getBoundingClientRect().top>=r.bottom;}));
  await shot(p,"A6-driver-long");await p.click("#drvClose");await p.waitForTimeout(200);
  ok("美食表「地區」不會一字一行",await p.evaluate(()=>{const e=document.querySelector("#food-0 .farea"),g=document.createRange();g.selectNodeContents(e);e.textContent="測試市場";g.selectNodeContents(e);return g.getClientRects().length===1;}));
  await p.locator("#sec-food").scrollIntoViewIfNeeded();await shot(p,"A7-food");

  console.log("舊資料相容");
  for(const s of ["old-kr","old-jp","live","past"]){
    await p.goto(URL0+"#/trip/"+s);await p.waitForFunction(t=>document.querySelector(".cover h1").textContent===t,s);
    await p.click("#bTravel");
    const r=await p.evaluate(()=>({q:[...document.querySelectorAll(".tv-quick>a")].map(a=>a.innerText).join(),st:[...document.querySelectorAll(".tv-stop")].map(s=>[...s.querySelectorAll(".nbtn")].map(x=>x.innerText).join())}));
    await p.click("#tvClose");
    if(s==="old-kr")ok("old-kr：飯店機場維持單一按鈕，座標沒核對標約略位置，沒座標只有 Google",r.q==="🏨 導航回飯店,✈️ 機場"&&r.st[0]==="Naver 導航（約略位置）,Google 地圖"&&r.st[1]==="Google 地圖",r);
    if(s==="old-jp")ok("非韓國不出現 Naver",r.st.join("|")==="Google 地圖,🚕 給司機看|Google 地圖",r);
    const cd=await p.isVisible(".countdown"),prep=await p.isVisible("#sec-prep");
    if(s==="live")ok("旅行中不顯示倒數",!cd&&prep);
    if(s==="past")ok("已結束不顯示倒數，也不顯示準備清單",!cd&&!prep);
    if(s==="old-kr"){const t=await p.innerText("#sec-prep");ok("沒有 prep 用通用項目，韓國另有入境卡和 Naver",/護照/.test(t)&&/e-arrivalcard\.go\.kr/.test(t)&&/安裝 Naver/.test(t)&&/3\/29.*起可辦理/.test(t),t);}
    if(s==="old-jp")ok("非韓國沒有入境卡項目",!/入境卡|Naver/.test(await p.innerText("#sec-prep")));
  }

  console.log("C 出發準備");
  await p.goto(URL0+"#/trip/seoul-test");await p.waitForSelector("#sec-prep");
  const items=()=>p.$$eval(".prep-item",l=>l.map(x=>x.querySelector(".pt").innerText+"|"+x.querySelector(".pm").innerText.replace(/\s+/g," ")+"|"+x.className));
  let it=await items();
  ok("依期限排序：逾期 → 固定 → 出發前 → 無期限",it.map(x=>x[0]).join("")==="逾固還沒",it);
  ok("逾期紅字",/逾期 2 天/.test(it[0])&&/late/.test(it[0])&&(await p.$eval(".late .pd",e=>getComputedStyle(e).color))==="rgb(200, 52, 74)",it[0]);
  ok("剩幾天＋已可辦理",/還有 4 天/.test(it[1])&&/已可辦理/.test(it[1]),it[1]);
  ok("未到辦理日",/3\/8.*起可辦理/.test(it[2]),it[2]);
  ok("url 只接受 http/https",(await hrefs(p,".pu")).join()==="https://example.com/a");
  ok("封面之後第一節、有快速跳到",await p.evaluate(()=>document.querySelector(".cover").nextElementSibling.id==="sec-prep"&&!!document.querySelector('.jumpbar [data-jump="sec-prep"]')));
  ok("註明只存在這支手機",(await p.innerText("#sec-prep")).includes("勾選只存在這支手機"));
  ok("封面倒數",(await p.innerText(".countdown"))==="還有 10 天出發");
  await p.check('[data-prep="b"]');it=await items();
  ok("勾選後移到最後、焦點還在",/逾期的事/.test(it[3])&&await p.evaluate(()=>document.activeElement.getAttribute("data-prep")==="b"),it);
  await p.evaluate(()=>document.getElementById("sec-prep").scrollIntoView({behavior:"instant"}));await shot(p,"C1-prep");
  await p.reload();await p.waitForSelector("#sec-prep");
  ok("重新整理後勾選還在",await p.isChecked('[data-prep="b"]')&&(await p.evaluate(()=>localStorage.getItem("tj.prep.seoul-test")))==='["b"]');
  await p.fill("#startDate","2030-03-21");await p.dispatchEvent("#startDate","change");
  it=await items();ok("改出發日，daysBefore 期限跟著變、固定期限不變",/3\/20/.test(it.find(x=>/^還不能/.test(x)))&&/3\/5/.test(it.find(x=>/^固定/.test(x)))&&(await p.innerText(".countdown")).includes("20"),it);
  await p.goto(URL0+"#/");await p.waitForSelector(".tcard");
  const cards=await p.$$eval(".tcard",l=>l.map(x=>[x.querySelector("h2").innerText,(x.querySelector(".cd")||{}).innerText||""]));
  const cd=Object.fromEntries(cards);
  ok("集錦牆倒數＋最近一項未完成",/還有 10 天出發/.test(cd["首爾測試"])&&/下一件：固定期限的事/.test(cd["首爾測試"]),cd);
  ok("旅行中、已結束的卡片沒有倒數",cd.live===""&&cd.past==="");
  await shot(p,"C2-wall",{fullPage:true});
  await p.goto(URL0+"#/trip/seoul-test");await p.waitForSelector("#sec-prep");await p.emulateMedia({media:"print"});
  ok("列印：沒有按鈕，清單還在",await p.evaluate(()=>[...document.querySelectorAll("button,.nbtn,.btn,.jumpbar,.offline,#driver")].every(e=>!e.offsetHeight)&&document.getElementById("sec-prep").offsetHeight>0));
  await shot(p,"C3-print",{fullPage:true});await p.emulateMedia({media:null});

  console.log("D 手機頂欄");
  const barH=()=>p.$eval(".topbar",e=>e.offsetHeight);
  ok("390px 只佔一列",(await barH())<=64,await barH());
  ok("看得到的按鈕：集錦牆、旅行模式、更多",(await p.$$eval("#barbtns .btn",l=>l.filter(x=>x.offsetHeight).map(x=>x.innerText).join()))==="← 集錦牆,旅行模式,更多");
  await p.evaluate(()=>scrollTo(0,0));await p.click("#bMore");
  ok("更多裡有分享、列印、下載",await p.isVisible("#bShare")&&await p.isVisible("#bPrint")&&await p.isVisible("#bBook"));
  await shot(p,"D1-more");await p.keyboard.press("Escape");ok("Esc 收起",!(await p.isVisible("#bShare")));
  ok("沒有水平捲動",await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.setViewportSize({width:320,height:700});ok("320px 也是一列",(await barH())<=64,await barH());await shot(p,"D2-320");
  await p.setViewportSize({width:1280,height:800});
  ok("桌機維持五個按鈕一列",(await p.$$eval("#barbtns .btn",l=>l.filter(x=>x.offsetHeight).map(x=>x.innerText).join()))==="← 集錦牆,手機旅行模式,分享,列印／PDF,⬇ 下載旅遊書"&&(await barH())<=64);
  await shot(p,"D3-desktop");await p.setViewportSize({width:390,height:844});
  ok("html2pdf 還沒按下載前不載入",await p.evaluate(()=>!window.html2pdf&&!performance.getEntriesByType("resource").some(e=>/html2pdf/.test(e.name))));
  await p.click("#bMore");
  const [pdf]=await Promise.all([p.waitForEvent("download",{timeout:90000}),p.click("#bBook")]);
  await pdf.saveAs(path.join(SHOTS,"book.pdf"));ok("旅遊書 PDF 產得出來（本地 html2pdf）",fs.statSync(path.join(SHOTS,"book.pdf")).size>20000);
  const ink1=await inks(p,path.join(SHOTS,"book.pdf"));
  await p.evaluate(()=>scrollTo({top:document.documentElement.scrollHeight,behavior:"instant"}));
  if(!(await p.isVisible("#bBook")))await p.click("#bMore");
  const y=await p.evaluate(()=>scrollY),[pdf2]=await Promise.all([p.waitForEvent("download",{timeout:90000}),p.click("#bBook")]);
  await pdf2.saveAs(path.join(SHOTS,"book-scrolled.pdf"));const ink2=await inks(p,path.join(SHOTS,"book-scrolled.pdf"));
  ok("捲到頁尾後下載，每頁都有內容、和沒捲動時一樣",y>1000&&ink2.length>=4&&ink2.length===ink1.length&&ink2.every((v,i)=>v>0.003&&Math.abs(v-ink1[i])<0.003),{y,ink1,ink2});
  await c.close();

  console.log("A 導航（Android）");
  c=await ctx({userAgent:UA.android});p=await open(c,"#/trip/seoul-test");
  const ah=(await hrefs(p,"#food-0 .naver"))[0];
  ok("Android intent 連結",ah==="intent://route/public?dlat=37.58&dlng=126.96&dname="+encodeURIComponent("파란고래커피")+"&"+app+"#Intent;scheme=nmap;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;package=com.nhn.android.nmap;end",ah);
  ok("Android 搜尋也用 intent",(await hrefs(p,"#spot-1 .naver"))[0].startsWith("intent://search?query="));
  await c.close();

  console.log("B 離線");
  c=await ctx({userAgent:UA.ios});p=await open(c,"#/trip/seoul-test");
  await p.waitForFunction(()=>document.querySelector("[data-off]").textContent.includes("已可離線使用"),null,{timeout:20000});
  ok("顯示「已可離線使用」",true);
  await p.click(".offline summary");const help=await p.innerText(".offline");
  ok("加到主畫面說明",["Safari","加入主畫面","再輸入一次密碼","記住這台裝置","飛航模式"].every(x=>help.includes(x)));
  await p.locator(".offline").scrollIntoViewIfNeeded();await shot(p,"B1-offline-help");
  const swVer=fs.readFileSync(path.join(ROOT,"sw.js"),"utf8").match(/var V="([^"]+)"/)[1];
  const vs=["index.html","assets/unlock.js"].map(f=>fs.readFileSync(path.join(ROOT,f),"utf8").match(/\?v=[\w]+/g)).flat();
  ok("版本號全部一致",vs.length===6&&vs.every(x=>x==="?v="+swVer),vs);
  ok("外殼不再依賴 CDN",!/cdnjs|jsdelivr|unpkg/.test(fs.readFileSync(path.join(ROOT,"index.html"),"utf8")));
  const mf=JSON.parse(fs.readFileSync(path.join(ROOT,"manifest.webmanifest"),"utf8"));
  ok("manifest：standalone、相對路徑、圖示存在",mf.display==="standalone"&&mf.start_url==="./"&&mf.icons.every(i=>fs.existsSync(path.join(ROOT,i.src))));

  S.down=true;await c.setOffline(true);
  await p.reload();await p.waitForSelector(".cover");
  ok("離線重新整理：記住密碼者直接看到行程",(await p.innerText(".cover h1"))==="首爾測試");
  ok("離線時底圖立刻退回，標記還在",await p.evaluate(()=>document.getElementById("map").classList.contains("fallback")&&!!document.querySelector("#map .leaflet-marker-icon")));
  await p.click("#bTravel");ok("離線旅行模式可用",(await p.$$(".tv-stop")).length===6);await shot(p,"B2-offline-travel");
  await p.click("#tvClose");await p.click("#bMore");
  const [od]=await Promise.all([p.waitForEvent("download",{timeout:90000}),p.click("#bBook")]);ok("離線也能下載旅遊書",fs.statSync(await od.path()).size>20000);
  await p.evaluate(()=>localStorage.removeItem("tj.pw.v1"));await p.reload();await p.fill("#pw",PW);await p.uncheck("#remember");await p.click("#go");await p.waitForSelector(".cover");
  ok("離線且沒記住密碼：輸入密碼仍能解鎖",true);
  await p.goto(URL0+"index.html?x=1#/");await p.waitForSelector("#pw");ok("離線時帶查詢字串的網址也打得開",true);
  S.down=false;await c.setOffline(false);

  const oldEnc=S.enc;
  const T2=JSON.parse(JSON.stringify(TRIPS));T2[0].title="首爾測試新版";S.enc=await encFile(T2,PW);
  await p.goto(URL0+"#/trip/seoul-test");await p.reload();await p.fill("#pw",PW);await p.click("#go");await p.waitForSelector(".cover");
  ok("只換加密檔、不改 sw.js，同一分頁重新整理就看到新內容",(await p.innerText(".cover h1"))==="首爾測試新版");
  S.down=true;await c.setOffline(true);await p.reload();await p.waitForSelector(".cover");
  ok("新內容也存進離線版",(await p.innerText(".cover h1"))==="首爾測試新版");S.down=false;await c.setOffline(false);

  S.delay=15000;let t0=Date.now();await p.reload({waitUntil:"commit",timeout:30000});await p.waitForSelector(".cover",{timeout:30000});let ms=Date.now()-t0;
  ok("網路很慢時約 4 秒退回快取（"+ms+"ms）",ms>=3500&&ms<8000);S.delay=0;await p.waitForTimeout(300);

  await p.evaluate(()=>caches.open("other-project-cache"));
  S.ver="testnext";
  await p.evaluate(()=>navigator.serviceWorker.getRegistration().then(r=>r.update()));
  await p.waitForFunction(()=>caches.keys().then(k=>k.includes("travel-journal-shell-testnext")&&k.filter(x=>x.startsWith("travel-journal-shell-")).length===1),null,{timeout:20000});
  ok("改版後清掉自己的舊快取，不動同網域其他專案的",await p.evaluate(()=>caches.has("other-project-cache")));
  ok("沒有快取地圖圖磚",await p.evaluate(async()=>{for(const k of await caches.keys())for(const r of await (await caches.open(k)).keys())if(/tile|arcgis/.test(r.url))return false;return true;}));
  S.ver=null;await c.close();
  /* 反向驗證：同樣的步驟，把 sw.js 的 no-cache 拿掉就應該看到舊內容，證明上面那條真的測得到 */
  const newEnc=S.enc;
  async function afterSwap(off){
    S.noCacheOff=off;S.enc=oldEnc;
    const c=await ctx();let p=await open(c,"#/trip/seoul-test");
    await p.waitForFunction(()=>document.querySelector("[data-off]").textContent.includes("已可離線使用"),null,{timeout:20000});
    await p.close();p=await c.newPage();await p.goto(URL0+"#/trip/seoul-test");await p.waitForSelector(".cover");
    S.enc=newEnc;await p.close();p=await c.newPage();await p.goto(URL0+"#/trip/seoul-test");await p.waitForSelector(".cover");
    const t=await p.innerText(".cover h1");await c.close();S.noCacheOff=false;return t;
  }
  const on=await afterSwap(false),off=await afterSwap(true);
  ok("伺服器給 10 分鐘快取，換加密檔仍立刻更新",on==="首爾測試新版",on);
  ok("拿掉 no-cache 就會卡在舊內容（反向驗證）",off==="首爾測試",off);

  console.log("E 設定密碼工具");
  S.enc=await encFile(TRIPS,PW);c=await ctx();p=await c.newPage();p.on("pageerror",e=>errs.push(e.message));
  const reqs=[];p.on("request",r=>{if(!/^(file|blob|data):/.test(r.url()))reqs.push(r.url());});
  await p.goto("file://"+path.join(ROOT,"tools/set-password.html"));
  const pack={v:1,plcaes:[],slug:"seoul-test",set:{title:"首爾更新後",sub:"新副標"},
    places:[{list:"spots",match:"漁港市場",set:{addr:"新地址",ll:[37.1,127.1]}},{list:"food",match:"藍鯨",set:{ko:"고래",ll:[37.2,127.2],llOk:true}},{list:"spots",match:"不存在的地方",set:{ko:"x"}}],
    itemNav:[{day:2,match:"車站",nav:{name:"測試車站",ko:"테스트역",ll:[37.55,126.97],llOk:true}},{day:9,match:"車站",nav:{name:"x"}}],
    replace:[{path:"tips",day:1,find:"舊的",with:"$& 新的"},{path:"items",find:"自由活動",with:"休息"},{path:"alerts",find:"測試連假",with:"新連假"},{path:"tips",find:"沒有這句",with:"x"}]};
  const file=(name,text)=>({name,mimeType:"text/plain",buffer:Buffer.from(text)});
  const run=async()=>{const [d]=await Promise.all([p.waitForEvent("download"),p.click("#go")]);await p.waitForSelector("#after:not([hidden])");return fs.readFileSync(await d.path(),"utf8");};
  await p.setInputFiles("#file",file("trips.enc.js",S.enc));await p.waitForSelector("#oldpw");
  ok("選了加密檔會自動切換並要求目前的密碼",await p.isChecked("input[value=enc]")&&!(await p.isVisible("#pw")));
  await p.setInputFiles("#pack",file("pack.json",JSON.stringify(pack)));
  await p.fill("#oldpw","wrong-password");await p.click("#go");await p.waitForSelector(".msg.bad");
  ok("密碼錯會說明",(await p.innerText("#msg")).includes("目前的密碼不對"));
  await p.fill("#oldpw",PW);const enc1=await run(),out=await decFile(enc1,PW),o=out[0];
  const rep=await p.innerText("#report");
  ok("沿用同一密碼解得開；套用 8 項、略過 4 項（含不認得的欄位）",/已套用 8 項/.test(rep)&&/略過 4 項/.test(rep)&&/不認得的欄位「plcaes」/.test(rep)&&/不存在的地方/.test(rep)&&/沒有這句/.test(rep),rep);
  ok("set",o.title==="首爾更新後"&&o.sub==="新副標");
  ok("places：去括號比對、完全相同優先",o.spots[0].addr==="新地址"&&o.spots[0].ko===SEOUL.spots[0].ko&&o.food[1].ko==="고래"&&o.food[0].ko==="파란고래커피");
  ok("llOk 可由更新包設定；只換座標時舊的 llOk 會拿掉",o.food[1].llOk===true&&!("llOk" in o.spots[0])&&o.spots[0].ll[0]===37.1);
  ok("itemNav 放在第 4 個元素",o.days[1].items[0][3].ko==="테스트역"&&!o.days[1].items[0][2]);
  ok("replace：純文字取代",o.days[0].tips[0].text==="$& 新的提醒文字"&&o.days[0].items[5][1]==="休息"&&o.alerts.holiday[2]==="新連假");
  ok("其他行程沒被動到",JSON.stringify(out.slice(1))===JSON.stringify(TRIPS.slice(1)));
  await shot(p,"E1-tool",{fullPage:true});
  const [d2]=await Promise.all([p.waitForEvent("download"),p.click("#dlPlain")]);const plain=fs.readFileSync(await d2.path(),"utf8");
  const w={};new Function("window",plain)(w);
  ok("可下載更新後的 trips.js，並標明未加密",d2.suggestedFilename()==="trips.js"&&JSON.stringify(w.TRIPS)===JSON.stringify(out)&&(await p.innerText("#after")).includes("未加密"));
  for(const [name,text,re] of [["__proto__",'{"v":1,"slug":"seoul-test","set":{"__proto__":{"x":1}}}',/不允許的欄位/],["巢狀 constructor",'{"v":1,"slug":"seoul-test","places":[{"list":"spots","match":"漁港市場","set":{"a":{"constructor":1}}}]}',/不允許的欄位/],
    ["slug 不存在",'{"v":1,"slug":"nope"}',/沒有 slug/],["壞掉的 JSON","{",/不是正確的 JSON/]]){
    await p.setInputFiles("#pack",file("x.json",text));await p.click("#go");await p.waitForSelector(".msg.bad");
    ok("擋下更新包："+name,re.test(await p.innerText("#msg")),await p.innerText("#msg"));
  }
  /* trips.js 來源、換新密碼、不用更新包 */
  await p.reload();await p.setInputFiles("#file",file("trips.js",plain));await p.fill("#pw","another-pass-9");await p.fill("#pw2","another-pass-9");
  ok("來源 trips.js：新密碼加密後解得開",JSON.stringify(await decFile(await run(),"another-pass-9"))===JSON.stringify(out));
  ok("工具頁沒有任何連線",reqs.length===0,reqs);
  await c.close();
  S.enc=enc1;c=await ctx({userAgent:UA.ios});p=await open(c,"#/trip/seoul-test");
  ok("更新後的檔案放上網站能解鎖",(await p.innerText(".cover h1"))==="首爾更新後");
  await p.click("#bTravel");await p.click('.mtab[data-d="2"]');ok("更新包加的導航出現在旅行模式",(await p.innerText(".tv-to"))==="🧭 測試車站");
  await c.close();

  ok("全程沒有程式錯誤",errs.length===0,errs);
  await b.close();server.close();server.closeAllConnections();
  console.log("\n"+(n-bad)+" / "+n+" 通過，截圖在 "+SHOTS);
  process.exit(bad?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
