from pathlib import Path
p=Path('/mnt/data/rizik_v8/rizikfull')
app=p/'app.js'
s=app.read_text()
# Add robust coach functions before render
marker='function render(){populatePeriods();renderDashboardStats();renderScore();renderTables();renderGoals();renderReports();renderCharts();renderTopCategories();renderInsights();renderSavingsCoach();updateCloudUI();renderProfile();}'
coach=r'''function savingsCoachData(){
  const s=proRows('user_settings')[0]||{};
  const inc=sum(filteredMonth('income')), exp=sum(filteredMonth('expense')), surplus=inc-exp;
  const target=Math.max(0,Number(s.savings_target??5000));
  const rateTarget=Math.max(0,Math.min(100,Number(s.savings_rate_target??20)));
  const ratePlan=inc*rateTarget/100;
  const planned=Math.min(Math.max(target,ratePlan),Math.max(0,inc));
  const remaining=Math.max(0,planned-Math.max(0,surplus));
  const daysInMonth=new Date(selectedYear,selectedMonth+1,0).getDate();
  const elapsed=Math.min(daysInMonth, selectedYear===new Date().getFullYear() && selectedMonth===new Date().getMonth()?new Date().getDate():daysInMonth);
  const daysLeft=Math.max(1,daysInMonth-elapsed+1);
  const safeDaily=Math.max(0,(inc-exp-Math.max(0,target))/daysLeft);
  const cats={};filteredMonth('expense').forEach(x=>cats[x.category]=(cats[x.category]||0)+Number(x.amount||0));
  const leaks=Object.entries(cats).sort((a,b)=>b[1]-a[1]).slice(0,3);
  const noSpend=new Set(filteredMonth('expense').map(x=>x.date)).size;
  const noSpendDays=Math.max(0,daysInMonth-noSpend);
  const streakTarget=Math.max(0,Number(s.no_spend_target??8));
  const emergencyTarget=Math.max(0,Number(s.emergency_target||0));
  const emergencySaved=Math.max(0,sum(state.goals.filter(g=>/emergency|safety|reserve/i.test(g.name||'')),'saved'));
  return {s,inc,exp,surplus,target,rateTarget,ratePlan,planned,remaining,daysLeft,safeDaily,leaks,noSpendDays,streakTarget,emergencyTarget,emergencySaved};
}
function renderSavingsCoach(){
  const el=document.getElementById('savingsCoach'); if(!el)return;
  const d=savingsCoachData();
  const progress=d.planned?Math.min(100,Math.round(Math.max(0,d.surplus)/d.planned*100)):0;
  const gap=Math.max(0,d.remaining);
  const top=d.leaks[0];
  const cut=top?top[1]*.10:0;
  const emergencyPct=d.emergencyTarget?Math.min(100,Math.round(d.emergencySaved/d.emergencyTarget*100)):0;
  let title='Your money has a job'; let text='Save first, then spend what is safely available.'; let tone='neutral';
  if(d.inc===0){title='Start with a savings target';text='Add your income and Rizik will calculate a realistic amount you can save this month.';}
  else if(d.surplus<0){title='Stop the leak before saving more';text=`You are ${money(Math.abs(d.surplus))} over income this month. Protect cash flow first.`;tone='danger';}
  else if(gap>0){title=`You are ${money(gap)} away from your save-first target`;text=`Keep discretionary spending below ${money(d.safeDaily)} per day for the remaining days.`;tone='warn';}
  else {title='Save-first target reached';text=`Excellent. Your planned ${money(d.planned)} is covered. Extra surplus can accelerate a goal.`;tone='good';}
  el.innerHTML=`<div class="coach-hero ${tone}"><div class="coach-copy"><div class="eyebrow">RIZIK MONEY COACH</div><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="coach-actions"><button class="primary" id="coachGoalBtn">＋ Put money into a goal</button><button class="ghost" id="coachPlanBtn">Open savings plan</button></div></div><div class="coach-orb"><span>${progress}%</span><small>target covered</small></div></div>
  <div class="coach-metrics">
    <div class="coach-metric"><span>Planned saving</span><b>${money(d.planned)}</b><small>${d.rateTarget}% minimum / month</small></div>
    <div class="coach-metric featured"><span>Safe to spend / day</span><b>${money(d.safeDaily)}</b><small>${d.daysLeft} day${d.daysLeft===1?'':'s'} left in period</small></div>
    <div class="coach-metric"><span>Potential leak cut</span><b>${money(cut)}</b><small>${top?esc(top[0]):'Add expenses'} · 10% reduction</small></div>
    <div class="coach-metric"><span>No-spend days</span><b>${d.noSpendDays}</b><small>Target: ${d.streakTarget} days</small></div>
  </div>
  <div class="coach-bottom"><div class="coach-card-large"><div class="coach-card-title"><span>Save-first progress</span><b>${money(Math.max(0,d.surplus))} / ${money(d.planned)}</b></div><div class="coach-progress"><i style="width:${progress}%"></i></div><div class="coach-foot"><span>${gap?money(gap)+' still needed':'Target reached ✓'}</span><span>${progress}%</span></div></div>
  <div class="coach-card-large"><div class="coach-card-title"><span>Emergency runway</span><b>${d.emergencyTarget?emergencyPct+'%':'Not set'}</b></div><div class="coach-progress"><i style="width:${emergencyPct}%"></i></div><div class="coach-foot"><span>${d.emergencyTarget?money(d.emergencySaved)+' saved of '+money(d.emergencyTarget):'Set an emergency target in Save More'}</span><span>Safety net</span></div></div></div>
  <div class="coach-tip"><div class="tip-icon">✦</div><div><b>Rizik recommendation</b><p>${top?`Cutting ${esc(top[0])} by 10% could free about ${money(cut)} this month.`:'Once you add a few expenses, Rizik will detect your biggest spending leak.'} ${d.surplus>0?'Move the saved amount to a goal instead of leaving it available to spend.':''}</p></div></div>`;
  document.getElementById('coachGoalBtn')?.addEventListener('click',()=>{if(!state.goals.length){go('savings');return}const g=state.goals[0],v=prompt(`How much do you want to save into “${g.name}”?`,String(Math.max(500,Math.round(Math.max(0,d.surplus)*.25))));if(v===null)return;const amount=Math.max(0,Number(v)||0);if(!amount)return;rfUpdateGoal(g.id,{saved:Number(g.saved||0)+amount}).then(refreshData).catch(e=>alert(e.message||e));});
  document.getElementById('coachPlanBtn')?.addEventListener('click',()=>{go('protools');setTimeout(()=>document.querySelector('[data-tool="savings"]')?.click(),80);});
}
'''
if marker not in s: raise SystemExit('render marker not found')
s=s.replace(marker,coach+'\n'+marker)
# Fix renderProTools references: renderSavingsCoach now exists.
# Update KEY/cache version and backup version
s=s.replace("const KEY='rizik-finance-v3';","const KEY='rizik-finance-v8';")
s=s.replace("version:5,exported_at", "version:8,exported_at")
app.write_text(s)

# Insert dashboard coach after insight strip
idx=p/'index.html'; h=idx.read_text()
needle='<div class="insight-strip" id="insightStrip"></div>'
h=h.replace(needle,needle+'\n      <div id="savingsCoach" class="savings-coach"></div>')
# Rename header branding subtly
h=h.replace('Premium Money Manager','Private Wealth & Savings Coach')
h=h.replace('Money Command Center','Money Command Center')
h=h.replace('Your money, clearly organized.','Save first. Spend with confidence.')
idx.write_text(h)

# Premium layer
css=p/'style.css'; c=css.read_text()
c += r'''

/* Rizik Finance v8 — Signature premium wealth-coach layer */
:root{--rf-gold:#c9a96a;--rf-ink:#10172a;--rf-glass:rgba(255,255,255,.72)}
body:before{content:"";position:fixed;inset:0;pointer-events:none;background:radial-gradient(circle at 80% -10%,rgba(102,81,232,.09),transparent 28%),radial-gradient(circle at 10% 20%,rgba(24,200,194,.06),transparent 24%);z-index:-1}
.brand-mark{background:linear-gradient(145deg,#c9a96a,#f0d79a 45%,#a9813d);box-shadow:0 8px 22px rgba(169,129,61,.25)}
.brand b{letter-spacing:-.02em}.sidebar{box-shadow:20px 0 55px rgba(17,24,43,.10)}
.topbar{backdrop-filter:blur(16px)}
.hero{position:relative;overflow:hidden;border:1px solid rgba(201,169,106,.22);box-shadow:0 20px 60px rgba(26,40,72,.13)}
.hero:after{content:"R";position:absolute;right:30px;bottom:-52px;font-family:Georgia,serif;font-size:180px;font-weight:700;color:rgba(201,169,106,.07);pointer-events:none}
.card{transition:transform .22s,box-shadow .22s,border-color .22s}.card:hover{transform:translateY(-3px);box-shadow:0 18px 40px rgba(26,40,72,.13);border-color:rgba(102,81,232,.20)}
.savings-coach{margin:20px 0 18px}.coach-hero{position:relative;display:flex;justify-content:space-between;gap:24px;align-items:center;padding:25px 28px;border-radius:24px;overflow:hidden;border:1px solid rgba(102,81,232,.16);background:linear-gradient(120deg,#151d35 0%,#202b4b 50%,#103b3b 100%);color:#fff;box-shadow:0 24px 70px rgba(16,23,42,.18)}
.coach-hero:before{content:"";position:absolute;width:280px;height:280px;border-radius:50%;right:100px;top:-190px;background:rgba(201,169,106,.15);filter:blur(2px)}
.coach-hero.good{background:linear-gradient(120deg,#102b2b,#163d3c 52%,#20304f)}.coach-hero.warn{background:linear-gradient(120deg,#25203a,#273451 55%,#3a2d22)}.coach-hero.danger{background:linear-gradient(120deg,#2b1824,#322139 55%,#412328)}
.coach-copy{position:relative;z-index:1}.coach-copy h2{margin:7px 0 7px;font-size:25px;letter-spacing:-.03em}.coach-copy p{margin:0;color:rgba(255,255,255,.72);font-size:11px;max-width:680px;line-height:1.6}.coach-actions{display:flex;gap:9px;margin-top:17px;flex-wrap:wrap}.coach-actions .ghost{border-color:rgba(255,255,255,.18);color:#fff;background:rgba(255,255,255,.06)}
.coach-orb{position:relative;z-index:1;width:112px;height:112px;border-radius:50%;display:grid;place-items:center;align-content:center;flex:none;background:radial-gradient(circle at 35% 30%,#fff,#d9c38f 16%,#7e6336 58%,#29334d 60%);box-shadow:inset 0 0 0 7px rgba(255,255,255,.12),0 15px 40px rgba(0,0,0,.25)}.coach-orb span{font-size:26px;font-weight:900}.coach-orb small{font-size:8px;color:rgba(255,255,255,.75)}
.coach-metrics{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:10px}.coach-metric{padding:16px 17px;border:1px solid var(--line);background:var(--panel);border-radius:16px;box-shadow:var(--shadow)}.coach-metric span,.coach-metric small{display:block;color:var(--muted);font-size:9px}.coach-metric b{display:block;font-size:21px;margin:7px 0 5px}.coach-metric.featured{border-color:rgba(24,200,194,.22);background:linear-gradient(135deg,rgba(24,200,194,.09),rgba(102,81,232,.06))}
.coach-bottom{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px}.coach-card-large{padding:16px;border:1px solid var(--line);background:var(--panel);border-radius:16px}.coach-card-title,.coach-foot{display:flex;justify-content:space-between;gap:12px;align-items:center}.coach-card-title span,.coach-foot{font-size:9px;color:var(--muted)}.coach-card-title b{font-size:11px}.coach-progress{height:8px;background:var(--panel2);border-radius:99px;overflow:hidden;margin:13px 0 8px}.coach-progress i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#c9a96a,#18c8c2,#6651e8)}
.coach-tip{display:flex;gap:12px;align-items:flex-start;margin-top:10px;padding:14px 16px;border-radius:16px;background:linear-gradient(120deg,rgba(201,169,106,.10),rgba(102,81,232,.06));border:1px solid rgba(201,169,106,.20)}.tip-icon{width:32px;height:32px;border-radius:10px;display:grid;place-items:center;background:rgba(201,169,106,.14);color:#a9813d;flex:none}.coach-tip b{font-size:10px}.coach-tip p{margin:4px 0 0;color:var(--muted);font-size:9px;line-height:1.55}
.dark .coach-metric,.dark .coach-card-large{background:#12192a}.dark .coach-tip{background:rgba(201,169,106,.07)}
@media(max-width:900px){.coach-metrics{grid-template-columns:repeat(2,1fr)}}@media(max-width:620px){.coach-hero{padding:20px;align-items:flex-start}.coach-orb{width:88px;height:88px}.coach-orb span{font-size:21px}.coach-copy h2{font-size:20px}.coach-bottom{grid-template-columns:1fr}.coach-metrics{grid-template-columns:1fr 1fr}.coach-metric b{font-size:18px}}
'''
css.write_text(c)

# update service worker cache version
sw=p/'sw.js'; sws=sw.read_text().replace('rizik-finance-v6','rizik-finance-v8').replace('rizik-finance-v7','rizik-finance-v8'); sw.write_text(sws)
# README update marker
r=p/'README.md'; rs=r.read_text(); rs=rs.replace('V6','V8').replace('v6','v8'); r.write_text(rs)
