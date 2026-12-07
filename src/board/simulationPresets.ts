import { CATEGORY_COLOR, CATEGORY_LABEL, ELEMENTS } from '../../data/periodic';

export interface SimulationPreset {
  id: string;
  title: string;
  description: string;
  subject: string;
  html: string;
}

const BASE_CSS = `
:root{--accent:#059669;--ink:#0f172a;--muted:#64748b}
*{box-sizing:border-box}
body{margin:0;background:#f8fafc}
.sim{max-width:980px;margin:0 auto;padding:14px;direction:rtl;color:var(--ink);font-family:Tahoma,system-ui,sans-serif}
.sim-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;flex-wrap:wrap}
.sim-head h1{font-size:20px;margin:0;font-weight:900}
.sim-head p{font-size:12px;color:var(--muted);margin:3px 0 0}
.sim-badge{font-size:10px;font-weight:700;color:var(--accent);background:#ecfdf5;border:1px solid #a7f3d0;border-radius:999px;padding:5px 9px}
.stage{background:#fff;border:1px solid #dbe4ee;border-radius:20px;overflow:hidden;box-shadow:0 16px 40px rgba(15,23,42,.08)}
.stage canvas{display:block;width:100%!important;height:auto!important}
.controls{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-top:10px;padding:10px;background:#fff;border:1px solid #e2e8f0;border-radius:14px}
.controls label{display:flex;align-items:center;gap:7px;font-size:12px;color:#334155;font-weight:600}
.controls input[type=range]{width:110px;accent-color:var(--accent)}
.controls select{border:1px solid #cbd5e1;border-radius:8px;padding:5px 7px;background:#fff;font-family:inherit}
.controls button{border:0;border-radius:9px;padding:7px 12px;background:var(--accent);color:#fff;font-weight:700;font-family:inherit;cursor:pointer}
.controls button.ghost{background:#f1f5f9;color:#334155}
.hint{font-size:11px;color:var(--muted);margin:8px 2px 0}
.vapor{position:absolute;border-radius:50%;background:rgba(2,132,199,.8);transform:translate(-50%,-50%);box-shadow:0 0 0 2px rgba(255,255,255,.35)}
`;

function simulationHtml(input: { title: string; subtitle: string; accent?: string; body: string; script: string }): string {
  return `<div class="sim" style="--accent:${input.accent ?? '#059669'}"><style>${BASE_CSS}</style>
<div class="sim-head"><div><h1>${input.title}</h1><p>${input.subtitle}</p></div><span class="sim-badge">p5.js + Matter.js · offline</span></div>
${input.body}
<script>${input.script}</script></div>`;
}

const waterCycle = simulationHtml({
  title: 'دورة الماء',
  subtitle: 'اضغط «تشغيل» وراقب التبخر والتكاثف والهطول. حرّك الحرارة والسرعة.',
  accent: '#0284c7',
  body: `<div class="stage" id="stage" style="position:relative"><div id="vaporLayer" style="position:absolute;inset:0;pointer-events:none;z-index:2"></div></div>
<div class="controls">
  <label>حرارة الشمس <input id="heat" type="range" min="0.4" max="2" step="0.1" value="1"></label>
  <label>سرعة الحركة <input id="speed" type="range" min="0.5" max="2" step="0.1" value="1"></label>
  <button id="pause">إيقاف</button><button id="reset" class="ghost">إعادة</button>
</div>
<p class="hint">انقر داخل المشهد لإضافة بخار. لا شبكة: كل الجسيمات تُحسب داخل المتصفح.</p>`,
  script: `
new p5(function(p){
  var clouds=[], rain=[], vapor=[], vaporEls=[], t=0, paused=false, heat=1, speed=1;
  var heatInput, speedInput, pauseBtn, vaporLayer;
  function makeVapor(x,y,r){
    vapor.push({x:x,y:y,r:r,s:.5+Math.random()});
    var el=document.createElement('div'); el.className='vapor'; vaporLayer.appendChild(el); vaporEls.push(el);
  }
  function reset(){
    clouds=[]; rain=[]; vapor=[]; t=0;
    for(var i=0;i<5;i++) clouds.push({x:100+i*170,y:110+Math.sin(i)*28,w:130,water:55+i*5});
    for(var j=0;j<34;j++) makeVapor(80+Math.random()*760,330+Math.random()*60,3+Math.random()*4);
  }
  p.setup=function(){
    p.createCanvas(900,520).parent('stage');
    p.textFont('Tahoma'); p.pixelDensity(1); vaporLayer=document.getElementById('vaporLayer'); reset();
    heatInput=document.getElementById('heat'); speedInput=document.getElementById('speed'); pauseBtn=document.getElementById('pause');
    heatInput.oninput=function(){heat=+this.value};
    speedInput.oninput=function(){speed=+this.value};
    pauseBtn.onclick=function(){paused=!paused;this.textContent=paused?'تشغيل':'إيقاف'};
    document.getElementById('reset').onclick=function(){paused=false;pauseBtn.textContent='إيقاف';reset()};
  };
  p.draw=function(){
    var i, y;
    for(y=0;y<380;y+=4){var k=y/380; p.stroke(p.lerpColor(p.color('#bae6fd'),p.color('#f0f9ff'),k)); p.line(0,y,900,y)}
    p.noStroke();
    p.fill('#fbbf24'); p.circle(760,82,66);
    p.fill(251,191,36,60); p.circle(760,82,100);
    for(i=0;i<12;i++){var a=p.frameCount*.01+i*.52; p.stroke('#fcd34d'); p.strokeWeight(3); p.line(760+Math.cos(a)*45,82+Math.sin(a)*45,760+Math.cos(a)*72,82+Math.sin(a)*72)}
    p.noStroke(); p.fill('#0369a1'); p.rect(0,380,900,140);
    for(i=0;i<9;i++){p.stroke(125,211,252,120); p.strokeWeight(2); p.noFill(); p.bezier(0,410+i*12,220,395+i*12,680,425+i*12,900,410+i*12)}
    p.noStroke(); p.fill('#075985'); p.textAlign(p.RIGHT,p.CENTER); p.textSize(15); p.text('المحيط',30,470);
    p.fill('#334155'); p.textAlign(p.CENTER,p.CENTER); p.textSize(15); p.text('التبخر',145,330);
    p.text('التكاثف',470,70); p.text('الهطول',760,300); p.text('التجمع',600,455);
    if(!paused){t+=.012*heat*speed;}
    for(i=0;i<clouds.length;i++){
      var c=clouds[i]; c.x+=.12*speed; if(c.x>1000)c.x=-160;
      if(!paused) c.water=Math.min(120,c.water+.08*heat);
      p.fill(248,250,252); p.stroke('#cbd5e1'); p.strokeWeight(2);
      p.circle(c.x,c.y,c.w*.62); p.circle(c.x+c.w*.28,c.y-8,c.w*.48); p.circle(c.x-c.w*.26,c.y+5,c.w*.45);
      p.noStroke(); p.fill(148,163,184,.28); p.rect(c.x-c.w*.38,c.y+18,c.w*.76,8,4);
      if(c.water>76 && Math.random()<.06*heat){rain.push({x:c.x+(Math.random()-.5)*c.w*.7,y:c.y+26,vy:3+Math.random()*3}); c.water-=7}
    }
    for(i=0;i<vapor.length;i++){
      var v=vapor[i]; if(!paused){v.y-=.45*v.s*heat; v.x+=Math.sin(t+v.y*.03)*.5}
      if(v.y<150){v.y=360+Math.random()*30; v.x=80+Math.random()*760}
      var el=vaporEls[i]; if(el){el.style.left=(v.x/900*100)+'%'; el.style.top=(v.y/520*100)+'%'; el.style.width=(v.r*2.3/900*100)+'%'; el.style.height=(v.r*2.3/520*100)+'%'}
    }
    for(i=rain.length-1;i>=0;i--){var d=rain[i]; if(!paused)d.y+=d.vy*speed; p.stroke('#38bdf8'); p.strokeWeight(2); p.line(d.x,d.y,d.x-3,d.y+11); if(d.y>390)rain.splice(i,1)}
    p.noStroke(); p.fill('#0f172a'); p.textAlign(p.CENTER,p.TOP); p.textSize(12);
    p.text('حرارة: '+heat.toFixed(1)+'×   بخار: '+vapor.length+'   مطر: '+rain.length,450,500);
  };
  p.mousePressed=function(){if(p.mouseX>0&&p.mouseX<900&&p.mouseY>0&&p.mouseY<520){makeVapor(p.mouseX,p.mouseY,4)}};
});`,
});

const pendulum = simulationHtml({
  title: 'البندول — قانون الطاقة',
  subtitle: 'اسحب الكرة، غيّر الطول والجاذبية، وراقب تحول الطاقة.',
  accent: '#7c3aed',
  body: `<div class="stage" id="stage" style="position:relative"><div id="vaporLayer" style="position:absolute;inset:0;pointer-events:none;z-index:2"></div></div>
<div class="controls">
  <label>الطول <input id="len" type="range" min="120" max="380" step="5" value="300"></label>
  <label>الجاذبية <input id="grav" type="range" min="0.2" max="2" step="0.1" value="1"></label>
  <button id="pause">إيقاف</button><button id="reset" class="ghost">إعادة</button>
</div>
<p class="hint">البندول مبني على قيود Matter.js؛ اسحب الكرة ثم اتركها. الطاقة تتحول بين حركية وكامنة.</p>`,
  script: `
new p5(function(p){
  var Engine=Matter.Engine, Bodies=Matter.Bodies, Constraint=Matter.Constraint, Composite=Matter.Composite, Body=Matter.Body;
  var engine, bob, rope, pivot={x:450,y:90}, length=300, paused=false, trail=[];
  function reset(){
    engine=Engine.create(); engine.gravity.y=1;
    bob=Bodies.circle(pivot.x+length,pivot.y,24,{restitution:.15,frictionAir:.005,density:.004});
    rope=Constraint.create({pointA:pivot,bodyB:bob,length:length,stiffness:.95});
    Composite.add(engine.world,[bob,rope]); trail=[];
  }
  p.setup=function(){
    p.createCanvas(900,520).parent('stage'); p.textFont('Tahoma'); p.pixelDensity(1); reset();
    document.getElementById('len').oninput=function(){length=+this.value; rope.length=length; trail=[]};
    document.getElementById('grav').oninput=function(){engine.gravity.y=+this.value};
    document.getElementById('pause').onclick=function(){paused=!paused;this.textContent=paused?'تشغيل':'إيقاف'};
    document.getElementById('reset').onclick=function(){paused=false;document.getElementById('pause').textContent='إيقاف';reset()};
  };
  p.draw=function(){
    p.background('#f5f3ff');
    for(var g=0;g<520;g+=26){p.stroke(196,181,253,80); p.line(0,g,900,g)}
    if(!paused) Engine.update(engine,16.666);
    p.noStroke(); p.fill('#ede9fe'); p.circle(pivot.x,pivot.y,30); p.fill('#6d28d9'); p.circle(pivot.x,pivot.y,12);
    p.stroke('#8b5cf6'); p.strokeWeight(3); p.line(pivot.x,pivot.y,bob.position.x,bob.position.y);
    trail.push({x:bob.position.x,y:bob.position.y}); if(trail.length>150)trail.shift();
    p.noFill(); p.stroke(139,92,246,60); p.strokeWeight(2); p.beginShape(); for(var i=0;i<trail.length;i++)p.vertex(trail[i].x,trail[i].y); p.endShape();
    p.noStroke(); p.fill('#7c3aed'); p.circle(bob.position.x,bob.position.y,48); p.fill(255,255,255,.5); p.circle(bob.position.x-8,bob.position.y-9,12);
    var speed=Math.hypot(bob.velocity.x,bob.velocity.y);
    p.fill('#4c1d95'); p.textAlign(p.RIGHT,p.TOP); p.textSize(15); p.text('الطول: '+length+' px',30,30); p.text('السرعة: '+speed.toFixed(2),30,52);
    p.text('الطاقة الحركية: '+(0.5*speed*speed).toFixed(1),30,74); p.text('اسحب الكرة',30,96);
  };
  p.mouseDragged=function(){
    if(Math.hypot(p.mouseX-bob.position.x,p.mouseY-bob.position.y)<60){
      Body.setPosition(bob,{x:p.mouseX,y:p.mouseY}); Body.setVelocity(bob,{x:0,y:0}); trail=[];
    }
  };
});`,
});

const waves = simulationHtml({
  title: 'تداخل الموجات',
  subtitle: 'موجتان تنتشران من مصدرين؛ راقب البناء والهدام عند تغيير التردد والمسافة.',
  accent: '#0891b2',
  body: `<div class="stage" id="stage" style="position:relative"><div id="vaporLayer" style="position:absolute;inset:0;pointer-events:none;z-index:2"></div></div>
<div class="controls">
  <label>تردد 1 <input id="f1" type="range" min="1" max="8" step="0.1" value="3"></label>
  <label>تردد 2 <input id="f2" type="range" min="1" max="8" step="0.1" value="3.6"></label>
  <label>السعة <input id="amp" type="range" min="10" max="70" step="1" value="38"></label>
  <button id="pause">إيقاف</button>
</div>
<p class="hint">الخطان الرقيقان موجتان، والخط السميك ناتج الجمع. عند تساوي التردد يتكوّن نمط ثابت.</p>`,
  script: `
new p5(function(p){
  var t=0,paused=false,f1=3,f2=3.6,amp=38;
  p.setup=function(){
    p.createCanvas(900,460).parent('stage'); p.textFont('Tahoma'); p.pixelDensity(1);
    document.getElementById('f1').oninput=function(){f1=+this.value};
    document.getElementById('f2').oninput=function(){f2=+this.value};
    document.getElementById('amp').oninput=function(){amp=+this.value};
    document.getElementById('pause').onclick=function(){paused=!paused;this.textContent=paused?'تشغيل':'إيقاف'};
  };
  p.draw=function(){
    p.background('#ecfeff');
    for(var x=0;x<900;x+=45){p.stroke(186,230,253);p.line(x,0,x,460)}
    for(var y=0;y<460;y+=45){p.stroke(186,230,253);p.line(0,y,900,y)}
    if(!paused)t+=.035;
    var mid=230;
    p.noFill(); p.strokeWeight(2);
    p.stroke('#0ea5e9'); p.beginShape(); for(var x1=0;x1<900;x1+=3)p.vertex(x1,mid+Math.sin(x1*.018*f1-t*2)*amp); p.endShape();
    p.stroke('#f97316'); p.beginShape(); for(var x2=0;x2<900;x2+=3)p.vertex(x2,mid+Math.sin(x2*.018*f2-t*2.4)*amp); p.endShape();
    p.stroke('#0f172a'); p.strokeWeight(4); p.beginShape(); for(var x3=0;x3<900;x3+=3){var y3=Math.sin(x3*.018*f1-t*2)+Math.sin(x3*.018*f2-t*2.4);p.vertex(x3,mid+y3*amp*.55)} p.endShape();
    p.noStroke(); p.fill('#0e7490'); p.circle(90,mid,20); p.fill('#c2410c'); p.circle(180,mid,20);
    p.fill('#164e63'); p.textAlign(p.RIGHT,p.TOP); p.textSize(14); p.text('المصدر 1',100,mid-40); p.text('المصدر 2',190,mid-40);
    p.text('التردد 1: '+f1.toFixed(1)+'   التردد 2: '+f2.toFixed(1),30,30); p.text('السعة: '+amp,30,52);
    p.textAlign(p.CENTER,p.BOTTOM); p.fill('#475569'); p.text('المسافة (x) ←',450,450);
  };
});`,
});



const genetics = simulationHtml({
  title: 'علم الوراثة — مربع بونت',
  subtitle: 'اختر genotypes الآباء، شاهد الاحتمالات والنسب، ثم اسحب عينة عشوائية.',
  accent: '#16a34a',
  body: `<div class="stage" id="stage" style="position:relative"><div id="vaporLayer" style="position:absolute;inset:0;pointer-events:none;z-index:2"></div></div>
<div class="controls">
  <label>الأب 1 <select id="p1"><option>AA</option><option selected>Aa</option><option>aa</option></select></label>
  <label>الأب 2 <select id="p2"><option>AA</option><option selected>Aa</option><option>aa</option></select></label>
  <button id="sample" class="ghost">عينة 200</button>
</div>
<p class="hint">A سائد (أخضر)، a متنحٍ (أصفر). المربع يعرض كل توليفة، والنسب تقديرية من عينة عشوائية.</p>`,
  script: `
new p5(function(p){
  var p1='Aa', p2='Aa', sample={AA:0,Aa:0,aa:0};
  function gametes(g){return g==='AA'?['A','A']:g==='aa'?['a','a']:['A','a']}
  function resample(){
    sample={AA:0,Aa:0,aa:0}; var a=gametes(p1), b=gametes(p2);
    for(var i=0;i<200;i++){var g=a[Math.floor(Math.random()*2)]+b[Math.floor(Math.random()*2)]; sample[g]++;}
  }
  p.setup=function(){
    p.createCanvas(900,520).parent('stage'); p.textFont('Tahoma'); p.pixelDensity(1); resample();
    document.getElementById('p1').onchange=function(){p1=this.value;resample()};
    document.getElementById('p2').onchange=function(){p2=this.value;resample()};
    document.getElementById('sample').onclick=function(){resample()};
  };
  p.draw=function(){
    p.background('#f0fdf4');
    p.noStroke(); p.fill('#166534'); p.textAlign(p.RIGHT,p.TOP); p.textSize(20); p.text('مربع بونت',30,24);
    p.textSize(12); p.fill('#475569'); p.text('الأب 1: '+p1+'   ×   الأب 2: '+p2,30,54);
    var a=gametes(p1), b=gametes(p2), x0=110, y0=130, cw=150, ch=110;
    p.fill('#dcfce7'); p.rect(x0-58,y0-48,58,ch*2,12);
    p.fill('#bbf7d0'); p.rect(x0,y0-48,cw*2,48,12);
    p.fill('#14532d'); p.textAlign(p.CENTER,p.CENTER); p.textSize(22); p.text(a[0],x0-29,y0+55); p.text(a[1],x0-29,y0+165);
    p.text(b[0],x0+75,y0-24); p.text(b[1],x0+225,y0-24);
    var combos=[a[0]+b[0],a[0]+b[1],a[1]+b[0],a[1]+b[1]];
    for(var i=0;i<4;i++){
      var x=x0+(i%2)*cw, y=y0+Math.floor(i/2)*ch;
      p.fill(combos[i]==='aa'?'#fef08a':'#86efac'); p.stroke('#16a34a'); p.strokeWeight(2); p.rect(x,y,cw,ch,10);
      p.noStroke(); p.fill('#14532d'); p.textSize(26); p.text(combos[i],x+cw/2,y+ch/2-8);
      p.textSize(10); p.fill('#166534'); p.text(combos[i]==='aa'?'متنحٍ':'سائد',x+cw/2,y+ch/2+22);
    }
    var total=sample.AA+sample.Aa+sample.aa, yy=410;
    p.fill('#14532d'); p.textAlign(p.RIGHT,p.CENTER); p.textSize(13); p.text('عينة 200: AA '+sample.AA+' · Aa '+sample.Aa+' · aa '+sample.aa,30,yy-20);
    var bars=[['AA',sample.AA,'#16a34a'],['Aa',sample.Aa,'#22c55e'],['aa',sample.aa,'#eab308']];
    for(var k=0;k<bars.length;k++){
      var w=Math.max(2,(bars[k][1]/Math.max(1,total))*520);
      p.noStroke(); p.fill('#e2e8f0'); p.rect(120,yy+k*26,520,16,8); p.fill(bars[k][2]); p.rect(120,yy+k*26,w,16,8);
      p.fill('#334155'); p.textAlign(p.RIGHT,p.CENTER); p.textSize(11); p.text(bars[k][0],105,yy+k*26+8);
    }
  };
});`,
});

const periodicRows = ELEMENTS.map((e) => [e.n, e.sym, e.ar, e.cat, e.r, e.c, e.mass]);
const periodicColors = CATEGORY_COLOR;
const periodicLabels = Object.fromEntries(Object.entries(CATEGORY_LABEL).map(([key, value]) => [key, value.ar]));

const periodicTable = simulationHtml({
  title: 'الجدول الدوري التفاعلي',
  subtitle: 'مرّر على أي عنصر لعرض اسمه، وانقر لرؤية العدد الذري والكتلة والفئة.',
  accent: '#4f46e5',
  body: `<div class="stage" id="stage"></div><p class="hint">118 عنصراً · ألوان الفئات · عربي/إنجليزي. كل البيانات مضمّنة داخل المحاكاة.</p>`,
  script: `
new p5(function(p){
  var ELEMENTS=${JSON.stringify(periodicRows)};
  var COLORS=${JSON.stringify(periodicColors)};
  var LABELS=${JSON.stringify(periodicLabels)};
  var selected=null, hover=null, cell=46, gap=4;
  function hit(mx,my){
    for(var i=0;i<ELEMENTS.length;i++){
      var e=ELEMENTS[i], x=32+(e[5]-1)*(cell+gap), y=56+(e[4]-1)*(cell+gap);
      if(mx>=x&&mx<=x+cell&&my>=y&&my<=y+cell)return e;
    }
    return null;
  }
  p.setup=function(){p.createCanvas(1000,620).parent('stage'); p.textFont('Tahoma'); p.pixelDensity(1)};
  p.draw=function(){
    p.background('#eef2ff');
    p.noStroke(); p.fill('#312e81'); p.textAlign(p.RIGHT,p.TOP); p.textSize(20); p.text('الجدول الدوري',28,18);
    p.textSize(11); p.fill('#475569'); p.text('مرّر/انقر على عنصر',28,44);
    for(var i=0;i<ELEMENTS.length;i++){
      var e=ELEMENTS[i], x=32+(e[5]-1)*(cell+gap), y=56+(e[4]-1)*(cell+gap);
      var col=COLORS[e[3]]||'#94a3b8';
      p.stroke(e===selected?'#0f172a':e===hover?'#312e81':'#ffffff'); p.strokeWeight(e===selected?3:1);
      p.fill(col); p.rect(x,y,cell,cell,7);
      p.noStroke(); p.fill('#0f172a'); p.textAlign(p.LEFT,p.TOP); p.textSize(7); p.text(e[0],x+3,y+2);
      p.textAlign(p.CENTER,p.CENTER); p.textSize(13); p.text(e[1],x+cell/2,y+cell/2+2);
    }
    if(hover){
      var e=hover, x=32+(e[5]-1)*(cell+gap), y=56+(e[4]-1)*(cell+gap);
      p.noFill(); p.stroke('#312e81'); p.strokeWeight(3); p.rect(x-2,y-2,cell+4,cell+4,8);
    }
    var d=selected||hover;
    p.noStroke(); p.fill('#ffffff'); p.rect(28,560,944,48,14);
    p.fill('#1e1b4b'); p.textAlign(p.RIGHT,p.CENTER); p.textSize(14);
    if(d){p.text(d[2]+' ('+d[1]+') — العدد '+d[0]+' — الكتلة '+d[6]+' — '+(LABELS[d[3]]||d[3]),50,584)}
    else{p.fill('#64748b'); p.text('اختر عنصراً لعرض تفاصيله',50,584)}
  };
  p.mouseMoved=function(){hover=hit(p.mouseX,p.mouseY)};
  p.mousePressed=function(){var e=hit(p.mouseX,p.mouseY); if(e)selected=e};
});`,
});

const matterPlayground = simulationHtml({
  title: 'مختبر التصادم — Matter.js',
  subtitle: 'أضف كرات، غيّر الجاذبية والارتداد، وشاهد التصادمات والطاقة.',
  accent: '#ea580c',
  body: `<div class="stage" id="stage" style="position:relative"><div id="vaporLayer" style="position:absolute;inset:0;pointer-events:none;z-index:2"></div></div>
<div class="controls">
  <label>الجاذبية <input id="grav" type="range" min="0" max="2" step="0.1" value="1"></label>
  <label>الارتداد <input id="bounce" type="range" min="0" max="1" step="0.05" value="0.72"></label>
  <button id="add">أضف كرة</button><button id="reset" class="ghost">إعادة</button>
</div>
<p class="hint">انقر داخل المشهد لإضافة كرة في الموضع. كل التصادمات يحسبها Matter.js محلياً.</p>`,
  script: `
new p5(function(p){
  var Engine=Matter.Engine, Bodies=Matter.Bodies, Composite=Matter.Composite, Body=Matter.Body;
  var engine, balls=[], colors=['#f97316','#0ea5e9','#22c55e','#a855f7','#eab308','#ef4444'];
  function reset(){
    engine=Engine.create(); engine.gravity.y=1;
    Composite.add(engine.world,[
      Bodies.rectangle(450,510,900,30,{isStatic:true}),
      Bodies.rectangle(10,260,20,520,{isStatic:true}),
      Bodies.rectangle(890,260,20,520,{isStatic:true})
    ]);
    balls=[];
    for(var i=0;i<5;i++)addBall(180+i*130,120+Math.random()*60);
  }
  function addBall(x,y){
    var b=Bodies.circle(x,y,16+Math.random()*14,{restitution:.72,friction:.01,density:.002});
    b.plugin={color:colors[balls.length%colors.length]}; Composite.add(engine.world,b); balls.push(b);
  }
  p.setup=function(){
    p.createCanvas(900,520).parent('stage'); p.textFont('Tahoma'); p.pixelDensity(1); reset();
    document.getElementById('grav').oninput=function(){engine.gravity.y=+this.value};
    document.getElementById('bounce').oninput=function(){var v=+this.value; for(var i=0;i<balls.length;i++)balls[i].restitution=v};
    document.getElementById('add').onclick=function(){addBall(120+Math.random()*660,60)};
    document.getElementById('reset').onclick=reset;
  };
  p.draw=function(){
    p.background('#fff7ed');
    for(var x=0;x<900;x+=45){p.stroke(254,215,170,80);p.line(x,0,x,520)}
    Engine.update(engine,16.666);
    p.noStroke(); p.fill('#7c2d12'); p.rect(0,500,900,20);
    for(var i=0;i<balls.length;i++){var b=balls[i]; p.fill(b.plugin.color); p.circle(b.position.x,b.position.y,b.circleRadius*2); p.fill(255,255,255,.4); p.circle(b.position.x-5,b.position.y-6,b.circleRadius*.5)}
    p.fill('#7c2d12'); p.textAlign(p.RIGHT,p.TOP); p.textSize(14); p.text('كرات: '+balls.length+'   الجاذبية: '+engine.gravity.y.toFixed(1),30,28);
  };
  p.mousePressed=function(){if(p.mouseX>0&&p.mouseX<900&&p.mouseY>0&&p.mouseY<500)addBall(p.mouseX,p.mouseY)};
});`,
});

const projectile = simulationHtml({
  title: 'حركة المقذوفات',
  subtitle: 'غيّر الزاوية والسرعة ثم أطلق؛ راقب المسار والمدى وأقصى ارتفاع.',
  accent: '#dc2626',
  body: `<div class="stage" id="stage"></div>
<div class="controls">
  <label>الزاوية <input id="angle" type="range" min="10" max="80" step="1" value="45"></label>
  <label>السرعة <input id="speed" type="range" min="8" max="30" step="1" value="18"></label>
  <button id="launch">أطلق</button><button id="reset" class="ghost">إعادة</button>
</div>
<p class="hint">المقاومة مهملة. كل الحسابات داخل المتصفح، والمسار يُرسم نقطة بنقطة.</p>`,
  script: `
new p5(function(p){
  var angle=45, speed=18, flying=false, t=0, trail=[], maxH=0, range=0;
  var x0=80, ground=470, g=9.8*14;
  function reset(){flying=false;t=0;trail=[];maxH=0;range=0;}
  p.setup=function(){
    p.createCanvas(900,520).parent('stage'); p.textFont('Tahoma'); p.pixelDensity(1);
    document.getElementById('angle').oninput=function(){angle=+this.value};
    document.getElementById('speed').oninput=function(){speed=+this.value};
    document.getElementById('launch').onclick=function(){reset();flying=true};
    document.getElementById('reset').onclick=reset;
  };
  p.draw=function(){
    p.background('#fef2f2');
    for(var y=80;y<ground;y+=40){p.stroke(254,202,202,100);p.line(0,y,900,y)}
    p.noStroke(); p.fill('#7f1d1d'); p.rect(0,ground,900,50);
    p.fill('#991b1b'); p.textAlign(p.RIGHT,p.TOP); p.textSize(14);
    p.text('الزاوية: '+angle+'°   السرعة: '+speed+' m/s',30,26);
    if(flying){
      t+=.016; var rad=angle*Math.PI/180;
      var x=x0+speed*Math.cos(rad)*t*16;
      var y=ground-(speed*Math.sin(rad)*t*16-.5*g*t*t);
      trail.push({x:x,y:y}); maxH=Math.max(maxH,ground-y); range=x-x0;
      if(y>=ground||x>900)flying=false;
    }
    p.noFill(); p.stroke('#dc2626'); p.strokeWeight(3); p.beginShape();
    for(var i=0;i<trail.length;i++)p.vertex(trail[i].x,trail[i].y); p.endShape();
    var rad2=angle*Math.PI/180;
    p.stroke('#991b1b'); p.strokeWeight(4); p.line(x0,ground,x0+Math.cos(rad2)*54,ground-Math.sin(rad2)*54);
    p.noStroke(); p.fill('#dc2626'); p.circle(x0,ground,16);
    p.fill('#7f1d1d'); p.textAlign(p.RIGHT,p.TOP); p.textSize(13);
    p.text('المدى: '+range.toFixed(0)+' px   أقصى ارتفاع: '+maxH.toFixed(0)+' px',30,50);
    p.textAlign(p.CENTER,p.BOTTOM); p.fill('#475569'); p.textSize(12); p.text('المسافة ←',450,510);
  };
});`,
});

const circuit = simulationHtml({
  title: 'الدائرة الكهربائية',
  subtitle: 'غيّر الجهد والمقاومة وراقب شدة التيار وسطوع المصباح.',
  accent: '#ca8a04',
  body: `<div class="stage" id="stage"></div>
<div class="controls">
  <label>الجهد <input id="volt" type="range" min="1" max="12" step="0.5" value="6"></label>
  <label>المقاومة <input id="res" type="range" min="1" max="20" step="0.5" value="6"></label>
</div>
<p class="hint">قانون أوم: التيار = الجهد ÷ المقاومة. سطوع المصباح يتناسب مع القدرة.</p>`,
  script: `
new p5(function(p){
  var volt=6, res=6, t=0;
  p.setup=function(){p.createCanvas(900,460).parent('stage');p.textFont('Tahoma');p.pixelDensity(1);
    document.getElementById('volt').oninput=function(){volt=+this.value};
    document.getElementById('res').oninput=function(){res=+this.value};
  };
  p.draw=function(){
    p.background('#fefce8'); t+=.04;
    var current=volt/res, power=volt*current, bright=p.constrain(power/36,0.05,1);
    p.stroke('#a16207'); p.strokeWeight(8); p.noFill(); p.rect(150,90,600,280,18);
    p.noStroke(); p.fill('#eab308'); p.rect(145,185,22,90,6);
    p.fill('#713f12'); p.textAlign(p.CENTER,p.CENTER); p.textSize(13); p.text('بطارية '+volt.toFixed(1)+'V',156,315);
    p.stroke('#a16207'); p.strokeWeight(6); p.line(420,90,520,90); p.noStroke(); p.fill('#f59e0b'); p.rect(420,70,100,40,8);
    p.fill('#713f12'); p.textSize(11); p.text('مقاومة '+res.toFixed(1)+'Ω',470,90);
    p.noStroke(); p.fill(250,204,21,80+bright*175); p.circle(700,230,70+bright*50);
    p.fill(254,240,138); p.circle(700,230,50); p.fill(250,204,21,180*bright); p.circle(700,230,32);
    for(var i=0;i<10;i++){var a=t+i*.63; var x=150+((a*40)%600); p.fill('#854d0e'); p.circle(x,90,7)}
    p.fill('#713f12'); p.textAlign(p.RIGHT,p.TOP); p.textSize(15);
    p.text('التيار: '+current.toFixed(2)+' A',30,26); p.text('القدرة: '+power.toFixed(1)+' W',30,50);
    p.text('سطوع المصباح: '+Math.round(bright*100)+'%',30,74);
  };
});`,
});

const photosynthesis = simulationHtml({
  title: 'البناء الضوئي',
  subtitle: 'غيّر الضوء وثاني أكسيد الكربون وراقب معدل الأكسجين.',
  accent: '#15803d',
  body: `<div class="stage" id="stage"></div>
<div class="controls">
  <label>الضوء <input id="light" type="range" min="0" max="100" step="1" value="70"></label>
  <label>CO₂ <input id="co2" type="range" min="0" max="100" step="1" value="60"></label>
</div>
<p class="hint">المعدل يزداد مع الضوء وCO₂ حتى حد التشبع. الفقاعات تمثل الأكسجين.</p>`,
  script: `
new p5(function(p){
  var light=70, co2=60, bubbles=[], oxygen=0, t=0;
  p.setup=function(){p.createCanvas(900,500).parent('stage');p.textFont('Tahoma');p.pixelDensity(1);
    document.getElementById('light').oninput=function(){light=+this.value};
    document.getElementById('co2').oninput=function(){co2=+this.value};
  };
  p.draw=function(){
    p.background('#f0fdf4'); t+=.02;
    var rate=Math.min(1,(light/100)*(co2/100)*1.8);
    p.noStroke(); p.fill('#dcfce7'); p.rect(0,370,900,130);
    p.fill('#166534'); p.rect(440,240,20,150,8);
    p.fill('#22c55e'); p.ellipse(400,250,150,80); p.ellipse(510,210,140,75); p.ellipse(450,180,100,60);
    p.fill('#facc15'); p.circle(760,90,72);
    for(var i=0;i<5;i++){var a=t+i*1.2; p.stroke(250,204,21,120); p.strokeWeight(3); p.line(760,90,760+Math.cos(a)*110,90+Math.sin(a)*110)}
    if(Math.random()<rate*.35)bubbles.push({x:380+Math.random()*170,y:330,r:3+Math.random()*5,vy:1+Math.random()*2});
    for(var b=bubbles.length-1;b>=0;b--){var d=bubbles[b]; d.y-=d.vy; if(d.y<60)bubbles.splice(b,1)}
    p.noStroke(); for(var k=0;k<bubbles.length;k++){p.fill(14,165,233,150);p.circle(bubbles[k].x,bubbles[k].y,bubbles[k].r*2)}
    oxygen+=rate*.12;
    p.fill('#14532d'); p.textAlign(p.RIGHT,p.TOP); p.textSize(15);
    p.text('الضوء: '+light+'%   CO₂: '+co2+'%',30,26);
    p.text('معدل البناء الضوئي: '+Math.round(rate*100)+'%',30,50);
    p.text('أكسجين متراكم: '+oxygen.toFixed(0)+' وحدة',30,74);
    p.textAlign(p.CENTER,p.BOTTOM); p.fill('#166534'); p.textSize(12); p.text('نبات أخضر + ضوء + CO₂ → سكر + O₂',450,480);
  };
});`,
});

const fractions = simulationHtml({
  title: 'مقارنة الكسور',
  subtitle: 'غيّر البسط والمقام لكسرين، وشاهد الأشرطة والمقارنة.',
  accent: '#7c3aed',
  body: `<div class="stage" id="stage"></div>
<div class="controls">
  <label>الكسر 1 <input id="n1" type="range" min="1" max="10" step="1" value="2"> / <input id="d1" type="range" min="2" max="12" step="1" value="4"></label>
  <label>الكسر 2 <input id="n2" type="range" min="1" max="10" step="1" value="3"> / <input id="d2" type="range" min="2" max="12" step="1" value="5"></label>
</div>
<p class="hint">كل شريط مقسوم إلى أجزاء متساوية. الجزء الملوّن هو البسط.</p>`,
  script: `
new p5(function(p){
  var n1=2,d1=4,n2=3,d2=5;
  function bind(id,set){var el=document.getElementById(id); el.oninput=function(){set(+this.value)}}
  p.setup=function(){p.createCanvas(900,460).parent('stage');p.textFont('Tahoma');p.pixelDensity(1);
    bind('n1',function(v){n1=v});bind('d1',function(v){d1=v});bind('n2',function(v){n2=v});bind('d2',function(v){d2=v});
  };
  function bar(y,n,d,color){
    var w=700,x=100,h=52;
    p.stroke('#cbd5e1'); p.strokeWeight(2); p.fill('#fff'); p.rect(x,y,w,h,10);
    for(var i=0;i<d;i++){var sw=w/d; if(i<n){p.noStroke();p.fill(color);p.rect(x+i*sw+1,y+1,sw-2,h-2,6)}}
    p.noStroke(); p.fill('#0f172a'); p.textAlign(p.CENTER,p.CENTER); p.textSize(16); p.text(n+' / '+d,x+w/2,y+h+26);
  }
  p.draw=function(){
    p.background('#faf5ff');
    p.noStroke(); p.fill('#5b21b6'); p.textAlign(p.RIGHT,p.TOP); p.textSize(20); p.text('أي الكسرين أكبر؟',30,24);
    bar(110,n1,d1,'#8b5cf6'); bar(260,n2,d2,'#22c55e');
    var a=n1/d1,b=n2/d2;
    p.textAlign(p.CENTER,p.CENTER); p.textSize(22); p.fill('#4c1d95');
    p.text(a>b?'الكسر 1 أكبر':a<b?'الكسر 2 أكبر':'الكسران متساويان',450,410);
    p.textSize(12); p.fill('#6b7280'); p.text(a.toFixed(2)+'   مقابل   '+b.toFixed(2),450,440);
  };
});`,
});

const tectonics = simulationHtml({
  title: 'حركة الصفائح',
  subtitle: 'حرّك الزمن وشاهد الصفيحتين والزلازل والبركان عند الحدود.',
  accent: '#b45309',
  body: `<div class="stage" id="stage"></div>
<div class="controls">
  <label>الزمن <input id="time" type="range" min="0" max="100" step="1" value="0"></label>
  <button id="quake">زلزال</button>
</div>
<p class="hint">الحدود المتقاربة ترفع الجبال؛ التباعد يصنع شقوقاً. النقاط الحمراء زلازل.</p>`,
  script: `
new p5(function(p){
  var time=0, quakes=[];
  p.setup=function(){p.createCanvas(900,480).parent('stage');p.textFont('Tahoma');p.pixelDensity(1);
    document.getElementById('time').oninput=function(){time=+this.value};
    document.getElementById('quake').onclick=function(){quakes.push({x:380+Math.random()*140,y:250+Math.random()*80,a:1})};
  };
  p.draw=function(){
    p.background('#fffbeb');
    var shift=time*1.4;
    p.noStroke(); p.fill('#d97706'); p.rect(0,260,450-shift*.15,220);
    p.fill('#92400e'); p.rect(450+shift*.15,260,450,220);
    p.fill('#f59e0b'); p.beginShape(); p.vertex(280,260); p.vertex(360,120); p.vertex(440,260); p.endShape();
    p.fill('#78350f'); p.beginShape(); p.vertex(460,260); p.vertex(540,160); p.vertex(620,260); p.endShape();
    p.stroke('#fbbf24'); p.strokeWeight(3);
    for(var i=0;i<8;i++){var y=300+i*18; p.line(300+Math.sin(time*.05+i)*20,y,600+Math.cos(time*.05+i)*20,y+8)}
    for(var q=quakes.length-1;q>=0;q--){var d=quakes[q]; p.noStroke();p.fill(239,68,68,d.a*255);p.circle(d.x,d.y,18);d.a-=.01;if(d.a<=0)quakes.splice(q,1)}
    p.noStroke(); p.fill('#78350f'); p.textAlign(p.RIGHT,p.TOP); p.textSize(15);
    p.text('الزمن: '+time+' مليون سنة',30,26); p.text('زلازل مسجلة: '+quakes.length,30,50);
    p.textAlign(p.CENTER,p.BOTTOM); p.fill('#92400e'); p.textSize(12); p.text('حد الصفيحتين',450,465);
  };
});`,
});

const reaction = simulationHtml({
  title: 'سرعة التفاعل',
  subtitle: 'غيّر درجة الحرارة والتركيز وراقب تصادم الجزيئات وسرعة التفاعل.',
  accent: '#be123c',
  body: `<div class="stage" id="stage"></div>
<div class="controls">
  <label>الحرارة <input id="temp" type="range" min="0" max="100" step="1" value="45"></label>
  <label>التركيز <input id="conc" type="range" min="10" max="100" step="1" value="60"></label>
</div>
<p class="hint">زيادة الحرارة والتركيز تزيد التصادمات الفعالة. الناتج يظهر أسفل المشهد.</p>`,
  script: `
new p5(function(p){
  var temp=45, conc=60, particles=[], product=0, t=0;
  function reset(){particles=[];for(var i=0;i<40;i++)particles.push({x:Math.random()*800+50,y:Math.random()*300+80,vx:(Math.random()-.5)*2,vy:(Math.random()-.5)*2,r:4+Math.random()*4})}
  p.setup=function(){p.createCanvas(900,480).parent('stage');p.textFont('Tahoma');p.pixelDensity(1);reset();
    document.getElementById('temp').oninput=function(){temp=+this.value};
    document.getElementById('conc').oninput=function(){conc=+this.value};
  };
  p.draw=function(){
    p.background('#fff1f2'); t+=.02;
    var energy=temp/100, rate=energy*(conc/100);
    for(var i=0;i<particles.length;i++){
      var q=particles[i]; q.x+=q.vx*(.5+energy*2); q.y+=q.vy*(.5+energy*2);
      if(q.x<40||q.x>860)q.vx*=-1; if(q.y<60||q.y>390)q.vy*=-1;
      p.noStroke(); p.fill(190,18,60,90); p.circle(q.x,q.y,q.r*2);
      if(Math.random()<rate*.002){q.r=Math.max(2,q.r-.05);product+=.01}
    }
    p.noStroke(); p.fill('#881337'); p.textAlign(p.RIGHT,p.TOP); p.textSize(15);
    p.text('الحرارة: '+temp+'   التركيز: '+conc,30,24);
    p.text('سرعة التفاعل: '+Math.round(rate*100)+'%',30,48);
    p.text('الناتج: '+product.toFixed(1),30,72);
    p.fill(244,63,94,Math.min(255,product*8)); p.rect(0,400,900,80);
    p.fill('#fff'); p.textAlign(p.CENTER,p.CENTER); p.textSize(13); p.text('المنتج',450,440);
  };
});`,
});

export const SIMULATION_PRESETS: SimulationPreset[] = [
  { id: 'water-cycle', title: 'دورة الماء', description: 'تبخر، تكاثف، هطول وتجمع مع تحكم في الحرارة والسرعة.', subject: 'علوم', html: waterCycle },
  { id: 'pendulum', title: 'البندول والطاقة', description: 'بندول Matter.js قابل للسحب مع تحكم في الطول والجاذبية.', subject: 'فيزياء', html: pendulum },
  { id: 'waves', title: 'تداخل الموجات', description: 'موجتان ومحصلة تداخلهما مع تحكم في التردد والسعة.', subject: 'فيزياء', html: waves },
  { id: 'genetics', title: 'علم الوراثة', description: 'مربع بونت وتوزيع الطرز الجينية مع عينة عشوائية.', subject: 'أحياء', html: genetics },
  { id: 'periodic-table', title: 'الجدول الدوري', description: '118 عنصراً تفاعلياً مع الأسماء العربية والفئات.', subject: 'كيمياء', html: periodicTable },
  { id: 'matter-playground', title: 'مختبر التصادم', description: 'كرات وقيود وجاذبية وارتداد باستخدام Matter.js.', subject: 'فيزياء', html: matterPlayground },
  { id: 'projectile', title: 'حركة المقذوفات', description: 'زاوية وسرعة ومسار ومقذوف مع مدى وأقصى ارتفاع.', subject: 'فيزياء', html: projectile },
  { id: 'circuit', title: 'الدائرة الكهربائية', description: 'جهد ومقاومة وتيار وسطوع مصباح وفق قانون أوم.', subject: 'فيزياء', html: circuit },
  { id: 'photosynthesis', title: 'البناء الضوئي', description: 'ضوء وCO₂ ومعدل أكسجين مع نبات وفقاعات.', subject: 'أحياء', html: photosynthesis },
  { id: 'fractions', title: 'مقارنة الكسور', description: 'كسران وأشرطة ملونة ومقارنة بصرية وعددية.', subject: 'رياضيات', html: fractions },
  { id: 'tectonics', title: 'حركة الصفائح', description: 'صفيحتان وزمن وزلازل وبركان عند الحدود.', subject: 'جغرافيا', html: tectonics },
  { id: 'reaction', title: 'سرعة التفاعل', description: 'حرارة وتركيز وتصادم جزيئات وناتج متفاعل.', subject: 'كيمياء', html: reaction },
];
