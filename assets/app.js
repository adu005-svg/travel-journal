/* 行程集錦 — 應用程式
   集錦牆（#/）與單趟行程（#/trip/<slug>）；資料來自 data/trips.js */
(function(){
"use strict";
var TRIPS=(window.TRIPS||[]).slice();
var COLORS=["#0e7c5a","#c8344a","#163e73","#dd8a45","#7059a5","#1e8ea5","#9a5b2f","#5f7d2c"];
function dc(d){return COLORS[(d-1)%COLORS.length];}
function esc(s){return String(s==null?"":s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
function gmap(q,where){return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(q+" "+(where||""));}
function $(id){return document.getElementById(id);}

/* ---------- 日期 ---------- */
var WK=["日","一","二","三","四","五","六"];
function parseD(s){var p=String(s).split("-");return new Date(Date.UTC(+p[0],+p[1]-1,+p[2]));}
function addD(d,n){return new Date(d.getTime()+n*864e5);}
function lbl(d){return (d.getUTCMonth()+1)+"/"+d.getUTCDate()+" ("+WK[d.getUTCDay()]+")";}
function short(d){return (d.getUTCMonth()+1)+"/"+d.getUTCDate();}
function todayUTC(){var t=new Date();return parseD(t.getFullYear()+"-"+String(t.getMonth()+1).padStart(2,"0")+"-"+String(t.getDate()).padStart(2,"0"));}
function statusOf(t){
  var now=todayUTC(),s=parseD(t.start),e=parseD(t.end);
  if(now<s)return {k:"soon",t:"即將出發"};
  if(now>e)return {k:"past",t:"旅遊回憶"};
  return {k:"live",t:"旅行中"};
}
function nights(t){return Math.round((parseD(t.end)-parseD(t.start))/864e5);}

/* ---------- 卡片縮圖（用景點座標畫，不需要圖磚） ---------- */
function thumb(t){
  var pts=(t.spots||[]).filter(function(s){return s.ll;});
  if(!pts.length)return '<svg viewBox="0 0 400 200"></svg>';
  var la=pts.map(function(s){return s.ll[0];}),lo=pts.map(function(s){return s.ll[1];});
  var la0=Math.min.apply(null,la),la1=Math.max.apply(null,la),lo0=Math.min.apply(null,lo),lo1=Math.max.apply(null,lo);
  var dla=Math.max(la1-la0,.02),dlo=Math.max(lo1-lo0,.02),pad=28;
  var W=400,H=200;
  var body=pts.map(function(s){
    var x=pad+((s.ll[1]-lo0)/dlo)*(W-pad*2);
    var y=H-pad-((s.ll[0]-la0)/dla)*(H-pad*2);
    return '<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="5" fill="'+dc(s.day||1)+'" fill-opacity=".85" stroke="#fff" stroke-width="1.4"/>';
  }).join("");
  var grid="";
  for(var i=1;i<6;i++)grid+='<line x1="'+(i*W/6)+'" y1="0" x2="'+(i*W/6)+'" y2="'+H+'" stroke="#cfd6d2" stroke-width=".6"/>';
  for(var j=1;j<3;j++)grid+='<line x1="0" y1="'+(j*H/3)+'" x2="'+W+'" y2="'+(j*H/3)+'" stroke="#cfd6d2" stroke-width=".6"/>';
  return '<svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+
    '<rect width="'+W+'" height="'+H+'" fill="#dfe4e1"/>'+grid+body+'</svg>';
}

/* ---------- 集錦牆 ---------- */
var F={q:"",year:"",theme:"",status:"",country:"",view:"cards"};
function allTags(){var m={};TRIPS.forEach(function(t){(t.tags||[]).forEach(function(x){m[x]=1;});});return Object.keys(m);}
function allYears(){var m={};TRIPS.forEach(function(t){m[parseD(t.start).getUTCFullYear()]=1;});return Object.keys(m).sort().reverse();}
function allCountries(){
  var out=[],seen={};
  TRIPS.forEach(function(t){if(!seen[t.country]){seen[t.country]=1;out.push({name:t.country,code:t.countryCode||""});}});
  return out;
}
function matches(t){
  var st=statusOf(t);
  if(F.country&&t.country!==F.country)return false;
  if(F.year&&String(parseD(t.start).getUTCFullYear())!==F.year)return false;
  if(F.theme&&(t.tags||[]).indexOf(F.theme)<0)return false;
  if(F.status&&st.k!==F.status)return false;
  if(F.q){
    var hay=[t.title,t.cities,t.highlight,t.region,t.country,(t.tags||[]).join(" "),
      (t.spots||[]).map(function(s){return s.name;}).join(" "),
      (t.food||[]).map(function(f){return f.name;}).join(" ")].join(" ").toLowerCase();
    if(hay.indexOf(F.q.toLowerCase())<0)return false;
  }
  return true;
}
function stats(){
  var d=0,sp=0,c={};
  TRIPS.forEach(function(t){d+=nights(t)+1;sp+=(t.spots||[]).length;c[t.country]=1;});
  return [[TRIPS.length,"趟旅程"],[Object.keys(c).length,"個國家"],[d,"天在路上"],[sp,"個景點"]];
}
function wallHTML(){
  var list=TRIPS.filter(matches).sort(function(a,b){return parseD(b.start)-parseD(a.start);});
  var cards=list.map(function(t){
    var st=statusOf(t),s=parseD(t.start),e=parseD(t.end);
    return '<a class="tcard" href="#/trip/'+esc(t.slug)+'">'+
      '<div class="thumb">'+thumb(t)+'<div class="shade"></div>'+
      '<span class="where">'+esc(t.country)+' ／ '+esc(t.region)+'</span>'+
      '<span class="badge '+st.k+'">'+st.t+'</span></div>'+
      '<div class="body"><h2>'+esc(t.title)+'</h2>'+
      '<div class="cities">'+esc(t.cities)+'</div>'+
      '<div class="when"><b>'+short(s)+' – '+short(e)+'</b><span>'+s.getUTCFullYear()+'</span></div>'+
      '<div class="hl">'+esc(t.highlight)+'</div>'+
      '<div class="tags">'+(t.tags||[]).map(function(x){return '<span class="tag">'+esc(x)+'</span>';}).join("")+'</div>'+
      '<div class="counts"><span>📍 '+(t.spots||[]).length+' 個景點</span><span>🍽 '+(t.food||[]).length+' 美食</span></div>'+
      '<div class="go">查看行程 →</div></div></a>';
  }).join("");
  var timeline=list.map(function(t){
    var s=parseD(t.start),e=parseD(t.end);
    return '<a class="tlrow" href="#/trip/'+esc(t.slug)+'"><span class="yr">'+s.getUTCFullYear()+'</span>'+
      '<span class="md">'+short(s)+' – '+short(e)+'</span>'+
      '<span class="ti"><b>'+esc(t.title)+'</b><small>'+esc(t.cities)+'</small></span></a>';
  }).join("");
  return '<div class="wrap">'+
   '<section class="hero">'+
    '<div class="eyebrow"><span class="rule"></span>TRAVEL JOURNAL ・ 行程集錦</div>'+
    '<div class="kicker">TRAVEL JOURNAL</div>'+
    '<h1>走過的旅程，<em>收藏成冊</em></h1>'+
    '<p class="lede">每趟旅程一張卡片：地圖、每日行程、景點與美食攻略。點進去看，或下載旅遊書帶著走。</p>'+
    '<div class="stats">'+stats().map(function(s){
      return '<div class="stat"><div class="n">'+s[0]+'</div><div class="l">'+s[1]+'</div></div>';}).join("")+'</div>'+
    '<div class="wallmap" id="wallmap" role="region" aria-label="旅遊足跡地圖"></div>'+
    '<div class="mapnote">⚠️ 底圖載入不到（可能離線，或被網路環境阻擋）；標記仍標示各趟旅程的位置。</div>'+
    '<div class="mapfoot"><label for="basemap">底圖：</label><select id="basemap">'+
      '<option value="">自動</option>'+BASEMAPS.map(function(b){return '<option value="'+b.id+'">'+b.name+'</option>';}).join("")+
      '<option value="none">不顯示底圖</option></select>'+
      ' ・ 旅遊足跡 ・ 數字＝該地行程數 ・ 點標記看行程並可直接前往</div>'+
   '</section>'+
   '<div class="toolbar">'+
     '<input type="search" id="fq" placeholder="搜尋行程、景點、美食…" value="'+esc(F.q)+'">'+
     '<select id="fyear"><option value="">全部年份</option>'+allYears().map(function(y){
       return '<option value="'+y+'"'+(F.year===y?" selected":"")+'>'+y+'</option>';}).join("")+'</select>'+
     '<select id="ftheme"><option value="">全部主題</option>'+allTags().map(function(x){
       return '<option value="'+esc(x)+'"'+(F.theme===x?" selected":"")+'>'+esc(x)+'</option>';}).join("")+'</select>'+
     '<select id="fstatus"><option value="">全部狀態</option>'+
       [["live","旅行中"],["soon","即將出發"],["past","旅遊回憶"]].map(function(s){
         return '<option value="'+s[0]+'"'+(F.status===s[0]?" selected":"")+'>'+s[1]+'</option>';}).join("")+'</select>'+
     '<span class="seg"><button data-view="cards" class="'+(F.view==="cards"?"on":"")+'">▦ 卡片</button>'+
       '<button data-view="tl" class="'+(F.view==="tl"?"on":"")+'">≡ 時間軸</button></span>'+
     '<span class="count">'+list.length+' / '+TRIPS.length+' 趟</span>'+
   '</div>'+
   '<div class="chips"><button class="cchip'+(F.country?"":" on")+'" data-c="">全部</button>'+
     allCountries().map(function(c){
       return '<button class="cchip'+(F.country===c.name?" on":"")+'" data-c="'+esc(c.name)+'">'+
         (c.code?'<span class="code">'+esc(c.code)+'</span>':'')+esc(c.name)+'</button>';}).join("")+'</div>'+
   (list.length?(F.view==="cards"?'<div class="cards">'+cards+'</div>':'<div class="tl">'+timeline+'</div>')
     :'<div class="empty">沒有符合條件的行程，換個篩選條件試試。</div>')+
   '<div class="wallfoot">資料存在 data/trips.js，新增一趟旅程就是加一個區塊。</div>'+
  '</div>';
}
function wallWire(){
  var q=$("fq");
  if(q)q.addEventListener("input",function(){F.q=this.value;var p=this.selectionStart;renderWall(true);
    var n=$("fq");if(n){n.focus();try{n.setSelectionRange(p,p);}catch(e){}}});
  ["fyear","ftheme","fstatus"].forEach(function(id){
    var el=$(id);if(el)el.addEventListener("change",function(){
      F[id.slice(1)]=this.value;renderWall(true);});
  });
  document.querySelectorAll(".seg button").forEach(function(b){
    b.addEventListener("click",function(){F.view=this.getAttribute("data-view");renderWall(true);});
  });
  document.querySelectorAll(".cchip").forEach(function(b){
    b.addEventListener("click",function(){F.country=this.getAttribute("data-c");renderWall(true);});
  });
}
function wallMap(){
  var host=$("wallmap");if(!host||!window.L)return;
  if(gMap){gMap.remove();gMap=null;}
  gMap=L.map("wallmap",{scrollWheelZoom:false});
  var groups={},pts=[];
  TRIPS.forEach(function(t){
    var c=(t.spots&&t.spots.length)?t.spots[0].ll:t.mapCenter;
    if(!c)return;
    var k=t.country+"/"+t.region;
    if(!groups[k])groups[k]={ll:c,trips:[]};
    groups[k].trips.push(t);
  });
  Object.keys(groups).forEach(function(k){
    var g=groups[k];pts.push(g.ll);
    var icon=L.divIcon({className:"nmk",html:'<span class="nmk-in" style="background:#c8344a">'+g.trips.length+'</span>',
      iconSize:[26,26],iconAnchor:[13,13],popupAnchor:[0,-14]});
    L.marker(g.ll,{icon:icon}).addTo(gMap).bindPopup(
      '<b>'+esc(k)+'</b><br>'+g.trips.map(function(t){
        return '<a href="#/trip/'+esc(t.slug)+'">'+esc(t.title)+' →</a>';}).join("<br>"));
  });
  if(pts.length>1)gMap.fitBounds(pts,{padding:[40,40]});
  else if(pts.length)gMap.setView(pts[0],9);
  else gMap.setView([35,129],5);
  tiles(gMap,host);
  setTimeout(function(){gMap.invalidateSize();},150);
}
var gMap=null;
function renderWall(keepScroll){
  var y=keepScroll?window.scrollY:0;
  $("app").innerHTML=wallHTML();
  $("foot").textContent="行程集錦 ・ 收藏與分享你的旅程";
  bar();wallWire();wallMap();
  window.scrollTo(0,y);
}

/* ---------- 底圖 ---------- */
var BASEMAPS=[
 {id:"osmfr",name:"街道（OSM）",u:"https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png",
  o:{maxZoom:18,subdomains:"abc",attribution:"&copy; OpenStreetMap contributors"}},
 {id:"osm",name:"街道（OSM 官方）",u:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  o:{maxZoom:18,attribution:"&copy; OpenStreetMap contributors"}},
 {id:"hot",name:"街道（HOT）",u:"https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png",
  o:{maxZoom:18,subdomains:"abc",attribution:"&copy; OpenStreetMap contributors, HOT"}},
 {id:"topo",name:"地形",u:"https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
  o:{maxZoom:17,subdomains:"abc",attribution:"&copy; OpenTopoMap (CC-BY-SA)"}},
 {id:"sat",name:"衛星空照",u:"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  o:{maxZoom:18,attribution:"Imagery &copy; Esri"}}
];
var pickedBase=null;
/* 韓國禁止地圖資料輸出，國外商業底圖放大會變「Map data not yet available」，
   所以優先用社群繪製、涵蓋完整的 OSM 系圖磚；衛星影像不受此限，放最後。 */
function tiles(mapObj,host){
  var layer=null,timer=null,manual=false,si=-1;
  function giveUp(){host.classList.remove("loading");host.classList.add("fallback");}
  function load(i){
    if(timer){clearTimeout(timer);timer=null;}
    if(layer){mapObj.removeLayer(layer);layer=null;}
    si=i;
    if(si<0||si>=BASEMAPS.length){giveUp();return;}
    var ok=false,fails=0,s=BASEMAPS[si];
    host.classList.add("loading");host.classList.remove("fallback");
    layer=L.tileLayer(s.u,s.o).addTo(mapObj);
    layer.on("tileload",function(){if(!ok){ok=true;if(timer){clearTimeout(timer);timer=null;}host.classList.remove("loading","fallback");}});
    layer.on("tileerror",function(){fails++;if(!ok&&fails>=3){if(manual)giveUp();else load(si+1);}});
    timer=setTimeout(function(){if(!ok){if(manual)giveUp();else load(si+1);}},5000);
  }
  var sel=$("basemap");
  if(sel){
    sel.value=pickedBase||"";
    sel.addEventListener("change",function(){
      pickedBase=this.value;
      if(pickedBase==="none"){manual=true;if(timer)clearTimeout(timer);if(layer){mapObj.removeLayer(layer);layer=null;}giveUp();return;}
      manual=!!pickedBase;
      var i=0;BASEMAPS.forEach(function(b,k){if(b.id===pickedBase)i=k;});
      load(manual?i:0);
    });
  }
  if(pickedBase==="none"){manual=true;giveUp();}
  else if(pickedBase){manual=true;var st=0;BASEMAPS.forEach(function(b,k){if(b.id===pickedBase)st=k;});load(st);}
  else load(0);
}

/* ---------- 單趟行程 ---------- */
var T=null,startOverride=null,tvDay=1,dMap=null,markers=[];
function startVal(){return startOverride||T.start;}
function dateOf(n){return addD(parseD(startVal()),n-1);}
function todayDayNo(){var d=Math.round((todayUTC()-parseD(startVal()))/864e5)+1;return (d>=1&&d<=T.days.length)?d:0;}
function sec(no,title,body,id){
  return '<section class="section"'+(id?' id="'+id+'"':'')+'><div class="sec-head"><span class="sec-no mono">'+String(no).padStart(2,"0")+'</span>'+
    '<span class="sec-title">'+title+'</span><span class="sec-line"></span></div>'+body+'</section>';
}
/* 每日行程文字裡的景點、餐廳 → 連到下方卡片 */
function linkTargets(){
  if(T._lt)return T._lt;
  var c=[];
  function add(list,pre){list.forEach(function(x,i){
    [x.name.replace(/（.*?）/g,"").trim()].concat(x.alias||[]).forEach(function(k){if(k&&k.length>=2)c.push({k:k,id:pre+i});});});}
  add(T.spots,"spot-");add(T.food,"food-");
  c.sort(function(a,b){return b.k.length-a.k.length;});
  return (T._lt=c);
}
function linkify(t){
  var c=linkTargets(),out="",buf="",i=0;
  while(i<t.length){
    var hit=null;
    for(var j=0;j<c.length;j++){if(t.substr(i,c[j].k.length)===c[j].k){hit=c[j];break;}}
    if(hit){out+=esc(buf)+'<a class="jl" href="#" data-jump="'+hit.id+'">'+esc(hit.k)+'</a>';buf="";i+=hit.k.length;}
    else{buf+=t.charAt(i);i++;}
  }
  return out+esc(buf);
}
function tripHTML(){
  var N=T.days.length;
  function irow(k,v){return '<div class="irow"><span class="ik">'+k+'</span><span class="iv">'+v+'</span></div>';}
  var cover='<section class="cover">'+
    '<div class="cover-eye">'+esc(T.region.toUpperCase?T.region:"")+' '+esc(T.country)+' ・ '+N+' DAYS ・ '+T.pax+' TRAVELERS</div>'+
    '<h1>'+esc(T.title)+'</h1>'+
    '<div class="sub">'+short(dateOf(1))+' – '+short(dateOf(N))+'・'+esc(T.sub||T.highlight)+'</div>'+
    '<p class="cover-tag">'+esc(T.intro||"")+'</p>'+
    '<div class="datebar no-print"><label for="startDate">出發日</label>'+
      '<input type="date" id="startDate" value="'+startVal()+'">'+
      '<span id="rangeLabel" class="mono" style="font-size:13px"></span>'+
      '<span class="hint">改出發日，全頁日期、星期與提醒會自動跟著更新。</span></div>'+
    '<div class="alerts" id="alerts"></div>'+
    '<div class="facts">'+
      '<div class="fact"><div class="k">✈ 航班</div><div class="v">'+esc(T.flight.airline)+'<small>'+esc(T.flight.out.replace(/^Day \d+　/,""))+'<br>'+esc(T.flight.back.replace(/^Day \d+　/,""))+'</small></div></div>'+
      '<div class="fact"><div class="k">🏨 住宿</div><div class="v">'+esc(T.hotel)+'<small>全程 '+(N-1)+' 晚</small></div></div>'+
      '<div class="fact"><div class="k">📍 內容</div><div class="v">'+T.spots.length+' 個景點 ・ '+T.food.length+' 間美食<small>'+esc(T.cities)+'</small></div></div>'+
    '</div>'+
    '<nav class="jumpbar no-print" aria-label="快速跳到">'+
      (T.howto?'<a href="#" data-jump="sec-howto">🚇 交通怎麼買</a>':'')+
      (T.admission?'<a href="#" data-jump="sec-admission">🎫 門票總覽</a>':'')+
      '<a href="#" data-jump="sec-days">🗓️ 每日行程</a>'+
      '<a href="#" data-jump="sec-map">🗺️ 地圖</a>'+
      '<a href="#" data-jump="sec-budget">💰 預算</a>'+
    '</nav></section>';

  var overview='<div class="table-scroll"><table class="otable"><thead><tr><th>日期</th><th>主題與重點</th></tr></thead><tbody>'+
    T.days.map(function(d){
      return '<tr><td class="dcell"><b>'+lbl(dateOf(d.day))+'</b><br><span class="mono" style="font-size:11px;color:var(--muted)">Day '+d.day+'</span></td>'+
        '<td class="theme"><a href="#" data-jump="day-'+d.day+'">'+d.icon+' '+esc(d.theme)+'</a>'+(d.isNew?'<span class="new">加碼</span>':'')+'</td></tr>';
    }).join("")+'</tbody></table></div>';

  var tFare=T.transport.some(function(r){return r[3];});
  var info='<div class="infogrid">'+
    '<div class="infocard"><h3>✈️ 航班</h3>'+irow("航空",esc(T.flight.airline))+irow("去程",esc(T.flight.out))+
      irow("回程",esc(T.flight.back))+irow("票價",'<span class="rate">'+esc(T.flight.price)+'</span>')+
      '<span class="srcline">資料：'+esc(T.flight.src||"尚無查核紀錄")+'</span></div>'+
    '<div class="infocard"><h3>🏨 住宿</h3>'+irow("飯店","<b>"+esc(T.hotel)+"</b>")+irow("晚數","全程 "+(N-1)+" 晚")+
      (T.hotelCost?
        irow("房型",esc(T.hotelCost.room||""))+
        irow("費用",'<span class="rate">'+esc(T.hotelCost.price||"")+'</span>'+(T.hotelCost.breakdown?'<br><small>'+esc(T.hotelCost.breakdown)+'</small>':''))+
        (T.hotelCost.charge?irow("扣款",esc(T.hotelCost.charge)):"")+
        '<span class="srcline">資料：'+esc(T.hotelCost.src||"尚無查核紀錄")+'</span></div>'
      :irow("人數",T.pax+" 人（請確認房型容納人數，或訂兩間）")+
      '<span class="srcline">資料：尚無查核紀錄</span></div>')+
    '<div class="infocard"><h3>🎫 票券</h3>'+T.tickets.map(function(r){return irow(r[0],esc(r[1]));}).join("")+
      '<span class="srcline">資料：'+esc(T.ticketsSrc||"尚無查核紀錄，出發前以官網為準")+'</span></div>'+
    '<div class="infocard"><h3>🚇 交通</h3><div class="table-scroll"><table class="otable">'+
      '<thead><tr><th>路段</th><th>交通</th><th>備註</th>'+(tFare?'<th>費用・付款</th>':'')+'</tr></thead><tbody>'+
      T.transport.map(function(r){return '<tr><td>'+esc(r[0])+'</td><td>'+esc(r[1])+'</td><td>'+esc(r[2])+'</td>'+(tFare?'<td>'+esc(r[3]||"")+'</td>':'')+'</tr>';}).join("")+
      '</tbody></table></div><span class="srcline">資料：'+esc(T.transportSrc||"尚無查核紀錄，時間為一般狀況估計")+'</span></div>'+
    '</div>';

  var td=todayDayNo();
  var rail=T.days.map(function(d){
    var c=dc(d.day);
    return '<div class="day" id="day-'+d.day+'" style="--dc:'+c+'">'+
      '<div class="day-head"><div class="day-no"><div class="n">'+d.day+'</div><div class="l">DAY</div></div>'+
      '<div><div class="dt">'+lbl(dateOf(d.day))+(td===d.day?' ・ 今天':'')+'</div>'+
      '<div class="th">'+d.icon+' '+esc(d.theme)+(d.isNew?'<span class="new">加碼</span>':'')+'</div></div></div>'+
      '<div class="day-body">'+d.items.map(function(i){
        return '<div class="stop"><div class="t">'+esc(i[0])+(i[2]?' <span class="new">新增</span>':'')+'</div><div class="x">'+linkify(i[1])+'</div></div>';
      }).join("")+'</div>'+
      (d.tips||[]).map(function(t){
        return '<div class="tip '+t.type+'"><span class="ti">'+(t.type==="warn"?"⚠️":"💡")+' '+esc(t.title)+'</span><span>'+esc(t.text)+'</span></div>';
      }).join("")+'</div>';
  }).join("");

  var spots='<div class="spots">'+T.spots.map(function(s,i){
    var c=dc(s.day);
    return '<div class="spot" id="spot-'+i+'" data-spot="'+i+'"><h3><span class="spot-no" style="background:'+c+'">'+(i+1)+'</span>'+
      esc(s.name)+(s.isNew?'<span class="new">新增</span>':'')+'</h3>'+
      '<div class="tagrow"><span class="area">'+esc(s.area)+'</span>'+
      '<span class="daytag" style="background:'+c+'">Day '+s.day+'</span><span class="hrs">'+esc(s.hrs)+'</span></div>'+
      '<div class="desc">'+esc(s.desc)+'</div>'+
      (s.blog?'<a class="bloglink" href="'+esc(s.blog.url)+'" target="_blank" rel="noopener">📖 看遊記：'+esc(s.blog.title)+'<small>'+esc(s.blog.site||"")+' ↗</small></a>':'')+
      '<a class="navlink no-print" href="'+gmap(s.name,T.region)+'" target="_blank" rel="noopener">在 Google 地圖開啟 →</a>'+
      '<span class="srcline">資料：尚無查核紀錄，營業時間出發前再確認</span></div>';
  }).join("")+'</div>';

  function st(n){var s="";for(var i=0;i<5;i++)s+=i<n?"★":"☆";return s;}
  var food='<div class="table-scroll"><table class="otable"><thead><tr><th>料理</th><th>地區</th><th>推薦</th><th>哪天</th></tr></thead><tbody>'+
    T.food.map(function(f,fi){
      return '<tr id="food-'+fi+'"><td style="font-weight:700">'+esc(f.name)+(f.isNew?'<span class="new">新增</span>':'')+
        '<br><a class="navlink no-print" href="'+gmap(f.name,T.region)+'" target="_blank" rel="noopener">地圖 →</a></td>'+
        '<td>'+esc(f.area)+'</td><td><span class="stars">'+st(f.rate)+'</span> <span style="color:var(--ink-soft)">'+esc(f.note)+'</span>'+
        '<span class="srcline">資料：尚無查核紀錄</span></td>'+
        '<td class="mono" style="font-size:12px;white-space:nowrap">Day '+f.day+'</td></tr>';
    }).join("")+'</tbody></table></div>';

  var utils='<div class="ucols">'+T.utils.map(function(u){
    return '<div class="ucard"><h3>'+esc(u[0])+'</h3><ul class="ulist">'+
      u[1].map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ul></div>';}).join("")+'</div>';

  var howto=T.howto?'<div class="ucols">'+T.howto.map(function(u){
    return '<div class="ucard"><h3>'+esc(u.title)+'</h3><ul class="ulist">'+
      u.items.map(function(x){return '<li>'+esc(x)+'</li>';}).join("")+'</ul></div>';}).join("")+'</div>'+
    (T.howtoSrc?'<span class="srcline">資料：'+esc(T.howtoSrc)+'</span>':''):'';
  var adm=T.admission?'<div class="table-scroll"><table class="otable"><thead><tr><th>哪天</th><th>地點</th><th>門票</th><th>怎麼買・要不要預約</th></tr></thead><tbody>'+
    T.admission.map(function(a){
      return '<tr><td class="mono" style="font-size:12px;white-space:nowrap">Day '+a.day+'</td>'+
        '<td style="font-weight:700">'+esc(a.name)+(a.pass?'<br><span class="new">Busan Pass '+esc(a.pass)+'</span>':'')+'</td>'+
        '<td>'+esc(a.fee)+'</td><td>'+esc(a.buy)+(a.src?'<span class="srcline">資料：'+esc(a.src)+'</span>':'')+'</td></tr>';
    }).join("")+'</tbody></table></div>'+
    (T.admissionNote?'<span class="srcline">'+esc(T.admissionNote)+'</span>':''):'';

  var used=[];T.spots.forEach(function(s){if(used.indexOf(s.day)<0)used.push(s.day);});used.sort(function(a,b){return a-b;});
  var mapSec='<div class="detailmap" id="map" role="region" aria-label="路線地圖"></div>'+
    '<div class="mapnote">⚠️ 底圖載入不到（可能離線，或被網路環境阻擋）；標記與日期篩選仍可正常使用，也可用下方選單換一個來源。</div>'+
    '<div class="maplegend" id="legend"><button class="lgd on" data-day="">全部</button>'+
    used.map(function(d){return '<button class="lgd" data-day="'+d+'"><i style="background:'+dc(d)+'"></i>Day '+d+' ・ '+lbl(dateOf(d))+'</button>';}).join("")+'</div>'+
    '<div class="mapfoot"><label for="basemap">底圖：</label><select id="basemap"><option value="">自動</option>'+
      BASEMAPS.map(function(b){return '<option value="'+b.id+'">'+b.name+'</option>';}).join("")+
      '<option value="none">不顯示底圖</option></select>'+
      ' ・ 編號對應「景點介紹」・ 顏色＝造訪日 ・ 點圖例只看單日 ・ 點標記跳到景點卡</div>';

  var b=T.budget||{};
  var budget='<div class="calc"><div class="calc-grid">'+
    (b.hotelTotalKRW?
      '<div><label for="bHotel">住宿 全程總價 ₩ <small>（實際訂房，依匯率換算）</small></label><input id="bHotel" type="number" min="0" step="1000" value="'+b.hotelTotalKRW+'"></div>':
      '<div><label for="bHotel">住宿 每晚總價 NT$ <small>（所有房間合計）</small></label><input id="bHotel" type="number" min="0" step="100" value="'+(b.hotelPerNight||0)+'"></div>')+
    '<div><label for="bFx">匯率 1 NT$ = ？韓元 <small>（出發前更新）</small></label><input id="bFx" type="number" min="1" step="0.1" value="'+(b.fx||45)+'"></div>'+
    '<div><label for="bFood">餐飲 每人每日 ₩</label><input id="bFood" type="number" min="0" step="5000" value="'+(b.foodPerDay||0)+'"></div>'+
    '<div><label for="bTix">門票體驗 每人合計 ₩</label><input id="bTix" type="number" min="0" step="10000" value="'+(b.ticketsPer||0)+'"></div>'+
    '<div><label for="bTrans">交通 每人合計 ₩</label><input id="bTrans" type="number" min="0" step="10000" value="'+(b.transPer||0)+'"></div>'+
    '</div><div id="bOut"></div>'+
    '<span class="srcline">'+(b.hotelTotalKRW?'機票為訂票截圖實價，住宿為 Agoda 訂房金額，其餘為可調整的估算值，非實際報價。':'機票為訂票截圖實價，其餘為可調整的估算值，非實際報價。')+'</span></div>';

  var parts=[["行程總覽",overview,"sec-overview"],["航班・住宿・票券",info,"sec-info"]];
  if(howto)parts.push(["交通怎麼買",howto,"sec-howto"]);
  parts.push(["每日行程",rail,"sec-days"],["景點介紹",spots,"sec-spots"]);
  if(adm)parts.push(["門票總覽",adm,"sec-admission"]);
  parts.push(["美食指南",food,"sec-food"],["實用旅遊資訊",utils,"sec-utils"],["路線地圖",mapSec,"sec-map"],["預算試算（"+T.pax+" 人）",budget,"sec-budget"]);
  return '<div class="wrap" id="book">'+cover+parts.map(function(p,i){return sec(i+1,p[0],p[1],p[2]);}).join("")+'</div>';
}
function calcBudget(){
  var g=function(id){var e=$(id);return e?(+e.value||0):0;};
  var fx=g("bFx")||45,P=T.pax,N=T.days.length;
  var flight=(T.flight&&T.flight.priceTotal)||0;
  var hotel=(T.budget&&T.budget.hotelTotalKRW)?g("bHotel")/fx:g("bHotel")*(N-1),food=g("bFood")*P*N/fx,tix=g("bTix")*P/fx,tr=g("bTrans")*P/fx;
  var total=flight+hotel+food+tix+tr;
  var f=function(n){return "NT$"+Math.round(n).toLocaleString("en-US");};
  var row=function(a,v){return '<div class="brow"><span>'+a+'</span><span class="c">'+v+'</span></div>';};
  var out=$("bOut");if(!out)return;
  out.innerHTML=row("機票（"+P+" 人・實價）",f(flight))+row("住宿 "+(N-1)+" 晚",f(hotel))+
    row("餐飲 "+N+" 天 × "+P+" 人",f(food))+row("門票與體驗 × "+P+" 人",f(tix))+row("交通 × "+P+" 人",f(tr))+
    '<div class="brow total"><span>合計</span><span class="c">'+f(total)+'</span></div>'+row("每人平均",f(total/P));
}
function checkAlerts(){
  var box=$("alerts");if(!box)return;
  var out=[],N=T.days.length,d1=dateOf(1),dN=dateOf(N),rl=$("rangeLabel");
  if(rl)rl.textContent=lbl(d1)+" → "+lbl(dN)+"・"+(N-1)+" 晚";
  var a=T.alerts||{};
  if(a.droneDay){
    var dd=dateOf(a.droneDay);
    if(dd.getUTCDay()!==6){
      var sat=null;for(var i=2;i<N;i++){if(dateOf(i).getUTCDay()===6){sat=i;break;}}
      out.push('<div class="alert">⚠️ 無人機秀只在週六。依目前的出發日，Day '+a.droneDay+' 是週'+WK[dd.getUTCDay()]+
        (sat?'；Day '+sat+' 才是週六，建議把兩天對調。':'；這趟沒有完整的週六可以看。')+'</div>');
    }else out.push('<div class="alert ok">✓ Day '+a.droneDay+' 是週六，剛好趕上廣安里無人機秀。</div>');
  }
  if(a.holiday){
    var h1=parseD(a.holiday[0]),h2=parseD(a.holiday[1]);
    if(d1<=h2&&dN>=h1)out.push('<div class="alert">⚠️ 行程碰到 '+esc(a.holiday[2])+'：採買人潮多，往機場車多、機場擁擠，最後一天出發時間已提早。</div>');
  }
  box.innerHTML=out.join("");
}
function tripMap(){
  var host=$("map");if(!host||!window.L)return;
  if(dMap){dMap.remove();dMap=null;markers=[];}
  dMap=L.map("map",{scrollWheelZoom:false}).setView(T.mapCenter||[35,129],T.mapZoom||11);
  var pts=[];
  T.spots.forEach(function(s,i){
    pts.push(s.ll);
    var icon=L.divIcon({className:"nmk",html:'<span class="nmk-in" style="background:'+dc(s.day)+'">'+(i+1)+'</span>',
      iconSize:[26,26],iconAnchor:[13,13],popupAnchor:[0,-14]});
    var mk=L.marker(s.ll,{icon:icon}).addTo(dMap).bindPopup(
      '<b>'+esc(s.name)+'</b><br>'+esc(s.area)+' ・ Day '+s.day+
      '<br><a href="'+gmap(s.name,T.region)+'" target="_blank" rel="noopener">在 Google 地圖開啟 →</a>');
    mk.on("click",function(){
      var c=document.querySelector('.spot[data-spot="'+i+'"]');if(!c)return;
      c.scrollIntoView({behavior:"smooth",block:"center"});
      c.classList.add("hot");setTimeout(function(){c.classList.remove("hot");},1600);});
    markers.push(mk);
  });
  if(pts.length)dMap.fitBounds(pts,{padding:[30,30]});
  document.querySelectorAll(".spot[data-spot]").forEach(function(card){
    var mk=markers[+card.getAttribute("data-spot")];
    card.addEventListener("mouseenter",function(){var e=mk.getElement();if(e)e.firstChild.classList.add("hot");});
    card.addEventListener("mouseleave",function(){var e=mk.getElement();if(e)e.firstChild.classList.remove("hot");});
  });
  var legend=$("legend");
  if(legend)legend.addEventListener("click",function(e){
    var b=e.target.closest(".lgd");if(!b)return;
    var sel=b.getAttribute("data-day");
    this.querySelectorAll(".lgd").forEach(function(x){x.classList.toggle("on",x===b);});
    var vis=[];
    T.spots.forEach(function(s,i){if(!sel||String(s.day)===sel){markers[i].addTo(dMap);vis.push(s.ll);}else dMap.removeLayer(markers[i]);});
    if(vis.length>1)dMap.fitBounds(vis,{padding:[40,40]});else if(vis.length)dMap.setView(vis[0],14);
  });
  tiles(dMap,host);
  setTimeout(function(){dMap.invalidateSize();},150);
}

/* ---------- 手機旅行模式 ---------- */
function spotByText(t){
  var hit=null;
  T.spots.forEach(function(s){if(!hit&&t.indexOf(s.name.replace(/（.*/,""))>=0)hit=s;});
  if(!hit)T.food.forEach(function(f){if(!hit&&t.indexOf(f.name)>=0)hit={name:f.name};});
  return hit;
}
function tvRender(){
  var tabs=$("tvTabs"),body=$("tvBody"),now=$("tvNow"),ttl=$("tvTitle");
  var td=todayDayNo();
  ttl.textContent=T.title+"・旅行模式";
  now.textContent=td?("今天是 Day "+td+" ・ "+lbl(dateOf(td))):("行程 "+short(dateOf(1))+" – "+short(dateOf(T.days.length)));
  tabs.innerHTML=T.days.map(function(d){
    return '<button class="mtab'+(d.day===tvDay?" on":"")+(d.day===td?" today":"")+'" data-d="'+d.day+'">'+
      '<b>D'+d.day+'</b><small>'+short(dateOf(d.day))+'</small></button>';}).join("");
  var d=T.days.filter(function(x){return x.day===tvDay;})[0],c=dc(d.day);
  body.innerHTML='<div class="tv-day">'+d.icon+' '+esc(d.theme)+'</div>'+
    '<div class="tv-sub">Day '+d.day+' ・ '+lbl(dateOf(d.day))+(d.day===td?' ・ 今天':'')+'</div>'+
    '<div class="tv-quick"><a href="'+gmap(T.hotel,T.region)+'" target="_blank" rel="noopener">🏨 導航回飯店</a>'+
      '<a class="alt" href="'+gmap("機場",T.region)+'" target="_blank" rel="noopener">✈️ 機場</a>'+
      (T.howto?'<a class="alt" href="#" data-jump="sec-howto">🚇 交通怎麼買</a>':'')+
      (T.admission?'<a class="alt" href="#" data-jump="sec-admission">🎫 門票總覽</a>':'')+'</div>'+
    (d.tips||[]).map(function(t){return '<div class="tv-tip '+t.type+'"><b>'+(t.type==="warn"?"⚠️ ":"💡 ")+esc(t.title)+'</b>　'+esc(t.text)+'</div>';}).join("")+
    d.items.map(function(i){
      var s=spotByText(i[1]);
      return '<div class="tv-stop" style="--dc:'+c+'"><div class="tt">'+esc(i[0])+'</div><div class="tx">'+linkify(i[1])+
        (s?'<br><a href="'+gmap(s.name,T.region)+'" target="_blank" rel="noopener">🧭 導航到 '+esc(s.name.replace(/（.*/,""))+'</a>'+
          (s.blog?'　<a href="'+esc(s.blog.url)+'" target="_blank" rel="noopener">📖 遊記</a>':''):'')+
        '</div></div>';}).join("");
  tabs.querySelectorAll(".mtab").forEach(function(b){
    b.addEventListener("click",function(){tvDay=+this.getAttribute("data-d");tvRender();
      var sc=document.querySelector(".tv-body");if(sc)sc.scrollTop=0;});});
  var act=tabs.querySelector(".mtab.on");if(act&&act.scrollIntoView)act.scrollIntoView({block:"nearest",inline:"center"});
}
function tvOpen(){if(!T)return;tvDay=todayDayNo()||1;$("travel").classList.add("on");document.body.classList.add("locked");tvRender();}
function tvClose(){$("travel").classList.remove("on");document.body.classList.remove("locked");}

/* ---------- 下載旅遊書（PDF） ---------- */
function toast(msg){
  var el=$("toast");el.textContent=msg;el.classList.add("on");
  clearTimeout(el._t);el._t=setTimeout(function(){el.classList.remove("on");},2600);
}
function downloadBook(btn){
  var node=$("book");
  if(!node||!window.html2pdf){window.print();return;}
  btn.disabled=true;btn.textContent="製作中…";
  var name=(T.title||"旅遊書").replace(/\s+/g,"")+"_"+startVal()+".pdf";
  var opt={margin:[10,10,12,10],filename:name,
    image:{type:"jpeg",quality:.95},
    html2canvas:{scale:2,useCORS:true,backgroundColor:"#ece7dc",ignoreElements:function(el){
      return el.classList&&(el.classList.contains("no-print")||el.classList.contains("detailmap")||
        el.classList.contains("maplegend")||el.classList.contains("mapfoot")||el.classList.contains("mapnote"));}},
    jsPDF:{unit:"mm",format:"a4",orientation:"portrait"},
    pagebreak:{mode:["css","legacy"],avoid:[".day",".spot",".ucard",".infocard",".calc"]}};
  var done=function(){btn.disabled=false;btn.textContent="⬇ 下載旅遊書";};
  var claudeSave=(window.claude&&window.claude.use)?window.claude.use("downloads"):null;
  if(claudeSave&&typeof claudeSave.then==="function"){
    html2pdf().set(opt).from(node).outputPdf("blob").then(function(blob){
      return claudeSave.then(function(d){
        if(!d)throw new Error("no-downloads");
        return d.save({filename:name,data:blob});
      });
    }).then(function(){toast("旅遊書已下載");done();},function(err){
      if(err&&err.code==="declined"){done();return;}
      toast("無法下載，改用「列印／PDF」");done();
    });
  }else{
    html2pdf().set(opt).from(node).save().then(function(){toast("旅遊書已下載");done();},function(){
      toast("無法產生 PDF，改用「列印／PDF」");done();});
  }
}
function share(){
  var url=location.href;
  if(navigator.share){navigator.share({title:document.title,url:url}).catch(function(){});return;}
  if(navigator.clipboard){navigator.clipboard.writeText(url).then(function(){toast("連結已複製");},function(){toast(url);});}
  else toast(url);
}

/* ---------- 頂欄 ---------- */
function bar(){
  var el=$("barbtns");
  if(!T){
    el.innerHTML='<span class="barlinks"><button id="lFav">收藏</button><span class="dot">・</span>'+
      '<button id="lShare">分享</button><span class="dot">・</span><button id="lTake">帶著走</button></span>';
    $("lFav").onclick=function(){toast("按 Ctrl/⌘ + D 可把這頁加入書籤");};
    $("lShare").onclick=share;
    $("lTake").onclick=function(){toast("點進任一趟行程，就能下載旅遊書帶著走");};
    return;
  }
  el.innerHTML='<a class="btn" href="#/">← 集錦牆</a>'+
    '<button class="btn" id="bTravel">手機旅行模式</button>'+
    '<button class="btn" id="bShare">分享</button>'+
    '<button class="btn" id="bPrint">列印／PDF</button>'+
    '<button class="btn btn-ink" id="bBook">⬇ 下載旅遊書</button>';
  $("bTravel").onclick=tvOpen;
  $("bShare").onclick=share;
  $("bPrint").onclick=function(){window.print();};
  $("bBook").onclick=function(){downloadBook(this);};
}

/* ---------- 路由 ---------- */
function renderTrip(){
  var keep={};["bHotel","bFx","bFood","bTix","bTrans"].forEach(function(id){var e=$(id);if(e)keep[id]=e.value;});
  $("app").innerHTML=tripHTML();
  $("foot").textContent="行程集錦 ・ "+T.title+" ・ 營業時間、票價與班次出發前請再以官網確認";
  document.title="行程集錦 — "+T.title;
  bar();
  Object.keys(keep).forEach(function(id){var e=$(id);if(e)e.value=keep[id];});
  ["bHotel","bFx","bFood","bTix","bTrans"].forEach(function(id){
    var e=$(id);if(e)e.addEventListener("input",calcBudget);});
  var sd=$("startDate");
  if(sd)sd.addEventListener("change",function(){startOverride=this.value;renderTrip();});
  checkAlerts();calcBudget();tripMap();
}
function route(){
  tvClose();
  var h=location.hash.replace(/^#/,"");
  var m=h.match(/^\/trip\/([^/?]+)/);
  if(m){
    var t=TRIPS.filter(function(x){return x.slug===decodeURIComponent(m[1]);})[0];
    if(t){T=t;startOverride=null;renderTrip();window.scrollTo(0,0);return;}
  }
  T=null;document.title="行程集錦 — 旅遊回憶 & 攻略";
  renderWall(false);
}
window.addEventListener("hashchange",route);
document.addEventListener("click",function(e){
  var a=e.target.closest&&e.target.closest("[data-jump]");if(!a)return;
  e.preventDefault();tvClose();
  var el=document.getElementById(a.getAttribute("data-jump"));
  if(!el)return;
  var id=el.id||"",small=/^(spot|food)-/.test(id);
  el.scrollIntoView({behavior:"smooth",block:small?"center":"start"});
  if(small){el.classList.add("hot");setTimeout(function(){el.classList.remove("hot");},1800);}
});
$("tvClose").onclick=tvClose;
document.addEventListener("keydown",function(e){if(e.key==="Escape")tvClose();});
route();
})();
