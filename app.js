const KEY='rizik-finance-v8';
const localDateString=(date=new Date())=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const today=localDateString();
let cloudConnected=false, cloudMode=true;
let state={income:[],expense:[],people:[],goals:[]};
let profile={full_name:'',phone:'',avatar_url:''};
let cashChart,expChart;
let selectedYear=new Date().getFullYear();
let selectedMonth=new Date().getMonth();
let theme=localStorage.getItem('rizik-theme')||'light';
let deferredInstallPrompt=null;

const money=n=>new Intl.NumberFormat('en-BD',{style:'currency',currency:'BDT',maximumFractionDigits:0}).format(Number(n)||0);
const sum=(a,k='amount')=>(a||[]).reduce((x,y)=>x+Number(y[k]||0),0);
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const pad=n=>String(n).padStart(2,'0');
const monthKey=(y,m)=>`${y}-${pad(m+1)}`;
const selectedKey=()=>monthKey(selectedYear,selectedMonth);
const monthLabel=(y,m,short=false)=>new Date(y,m,1).toLocaleString('en-US',{month:short?'short':'long'});
const years=()=>Array.from({length:100},(_,i)=>2020+i); // 2020–2099
const localDemo=()=>({income:[],expense:[],people:[],goals:[]});
function filteredMonth(type){return state[type].filter(x=>String(x.date||'').startsWith(selectedKey()));}
function score(){
  const inc=sum(filteredMonth('income')), exp=sum(filteredMonth('expense'));
  const due=sum(filteredMonth('people').filter(x=>x.status==='Due'));
  if(!inc)return 0;
  // Savings rate, due-payment exposure and goal progress are distinct signals.
  const savingsRate=Math.max(0,Math.min(1,(inc-exp)/inc));
  const dueHealth=1-Math.min(1,due/inc);
  const goalTarget=sum(state.goals,'target'), goalSaved=sum(state.goals,'saved');
  const goalProgress=goalTarget>0?Math.max(0,Math.min(1,goalSaved/goalTarget)):0;
  return Math.round((savingsRate*.60+dueHealth*.25+goalProgress*.15)*100);
}
function renderScore(){
  const s=score(), ring=document.getElementById('scoreRing');
  document.getElementById('healthScore').textContent=s; document.getElementById('ringPct').textContent=s+'%';
  ring.style.background=`conic-gradient(#18c8c2 ${s*3.6}deg,rgba(255,255,255,.10) 0deg)`;
  const b=document.getElementById('healthBadge');
  b.textContent=s>=80?'Excellent':s>=65?'Healthy':s>=45?'Needs attention':'Needs improvement';
  document.getElementById('healthText').textContent=s>=80?'Excellent balance between earning, spending and saving.':s>=65?'Good progress — keep your monthly savings consistent.':s>=45?'You are improving. Reduce unnecessary spending and build savings.':'Start with a simple monthly budget and make saving a priority.';
  const inc=sum(filteredMonth('income')), exp=sum(filteredMonth('expense')), due=sum(filteredMonth('people').filter(x=>x.status==='Due'));
  document.getElementById('scoreFactors').innerHTML=`<span>Saving ${inc?Math.max(0,Math.round((inc-exp)/inc*100)):0}%</span><span>Expense ${inc?Math.round(exp/inc*100):0}%</span><span>Due ${money(due)}</span>`;
}
function empty(msg='No records yet.',sub='Add your first record to see it here.'){return `<div class="empty"><div class="empty-icon">◌</div><b>${msg}</b><small>${sub}</small></div>`;}
function actionButtons(r,type){return `<div class="row-actions"><button class="edit" data-edit="${esc(r.id)}" data-kind="${type}" title="Edit">✎ <span>Edit</span></button><button class="delete" data-delete="${esc(r.id)}" data-kind="${type}" title="Delete">⌫ <span>Delete</span></button></div>`;}
function table(rows,cols,type){
  if(!rows.length)return empty();
  return `<table class="table"><thead><tr>${cols.map(c=>`<th>${c[1]}</th>`).join('')}<th>Action</th></tr></thead><tbody>${rows.map(r=>`<tr>${cols.map(c=>`<td>${c[0]==='amount'?money(r[c[0]]):c[0]==='type'?`<span class="type-pill ${String(r[c[0]]).toLowerCase()}">${esc(r[c[0]])}</span>`:c[0]==='status'?`<span class="status-pill ${String(r[c[0]]).toLowerCase()}">${esc(r[c[0]])}</span>`:esc(r[c[0]])}</td>`).join('')}<td>${actionButtons(r,type)}</td></tr>`).join('')}</tbody></table>`;
}
function renderTables(){
  const income=[...state.income].sort((a,b)=>b.date.localeCompare(a.date));
  const expense=[...state.expense].sort((a,b)=>b.date.localeCompare(a.date));
  const people=[...state.people].sort((a,b)=>b.date.localeCompare(a.date));
  document.getElementById('incomeList').innerHTML=table(income,[['date','Date'],['source','Source'],['amount','Amount'],['note','Note']],'income');
  document.getElementById('expenseList').innerHTML=table(expense,[['date','Date'],['category','Category'],['amount','Amount'],['note','Purpose']],'expense');
  document.getElementById('peopleList').innerHTML=table(people,[['date','Date'],['person','Person'],['amount','Amount'],['reason','Reason'],['status','Status']],'people');
  document.getElementById('incomeCount').textContent=`${income.length} record${income.length===1?'':'s'}`;
  document.getElementById('expenseCount').textContent=`${expense.length} record${expense.length===1?'':'s'}`;
  document.getElementById('peopleCount').textContent=`${people.length} record${people.length===1?'':'s'}`;
  const recent=[...state.income.map(x=>({...x,type:'Income',display:x.source})),...state.expense.map(x=>({...x,type:'Expense',display:x.category}))].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,8);
  document.getElementById('recentList').innerHTML=table(recent,[['date','Date'],['type','Type'],['display','Source / Category'],['amount','Amount'],['note','Note']],'transaction');
  // Reports are rendered by renderReports/filterReportList so search and filters stay active.
  document.querySelectorAll('[data-delete]').forEach(btn=>btn.onclick=async()=>{if(!confirm('Delete this record?'))return;try{if(cloudMode&&cloudConnected)await rfDeleteTransaction(btn.dataset.delete);else{['income','expense','people'].forEach(k=>state[k]=state[k].filter(x=>String(x.id)!==String(btn.dataset.delete)));localStorage.setItem(KEY,JSON.stringify(state));}await refreshData()}catch(e){alert(e.message||e)}});
  document.querySelectorAll('[data-edit]').forEach(btn=>btn.onclick=()=>openEditTransaction(btn.dataset.kind,btn.dataset.edit));
}
function renderGoals(){
  const el=document.getElementById('goalsList'),mini=document.getElementById('goalMini');
  const cards=state.goals.map(g=>{const p=g.target?Math.min(100,Math.round(g.saved/g.target*100)):0;return `<div class="goal"><div class="goal-title"><div><span class="eyebrow">SAVINGS GOAL</span><b>${esc(g.name)}</b></div><div class="row-actions"><button class="edit" data-goal-edit="${esc(g.id)}">✎ <span>Edit</span></button><button class="delete" data-goal-delete="${esc(g.id)}">⌫ <span>Delete</span></button></div></div><div class="progress"><i style="width:${p}%"></i></div><div class="goal-meta"><span>${money(g.saved)} / ${money(g.target)}</span><b>${p}%</b></div>${g.deadline?`<small class="deadline">Deadline: ${esc(g.deadline)}</small>`:''}<button class="primary add-save" data-goal="${esc(g.id)}" style="margin-top:15px;width:100%">＋ Add savings</button></div>`}).join('');
  el.innerHTML=cards||`<div class="panel goal-empty">${empty('No savings goals yet.','Create a goal such as Emergency Fund, Bike or Business.')}</div>`;
  mini.innerHTML=state.goals.slice(0,4).map(g=>{const p=g.target?Math.min(100,Math.round(g.saved/g.target*100)):0;return `<div class="mini-goal"><div class="goal-meta"><b>${esc(g.name)}</b><span>${p}%</span></div><div class="progress"><i style="width:${p}%"></i></div><div class="mini-money">${money(g.saved)} saved of ${money(g.target)}</div></div>`}).join('')||empty('No savings goals');
  document.querySelectorAll('[data-goal-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this savings goal?'))return;try{if(cloudMode&&cloudConnected)await rfDeleteGoal(b.dataset.goalDelete);else{state.goals=state.goals.filter(g=>String(g.id)!==String(b.dataset.goalDelete));localStorage.setItem(KEY,JSON.stringify(state));}await refreshData()}catch(e){alert(e.message||e)}});
  document.querySelectorAll('[data-goal-edit]').forEach(b=>b.onclick=()=>openEditGoal(b.dataset.goalEdit));
  document.querySelectorAll('[data-goal]').forEach(b=>b.onclick=async()=>{const g=state.goals.find(x=>String(x.id)===String(b.dataset.goal));if(!g)return;const v=prompt(`How much did you save for “${g.name}”?`,'1000');if(v===null)return;const amount=Math.max(0,Number(v)||0);if(!amount)return;try{if(cloudMode&&cloudConnected)await rfUpdateGoal(g.id,{saved:Number(g.saved)+amount});else{g.saved+=amount;localStorage.setItem(KEY,JSON.stringify(state));}await refreshData()}catch(e){alert(e.message||e)}});
}
function populatePeriods(){
  const ys=years(); if(!ys.includes(selectedYear))selectedYear=Math.min(2099,Math.max(2020,new Date().getFullYear()));
  const yOpts=ys.map(y=>`<option value="${y}" ${y===selectedYear?'selected':''}>${y}</option>`).join('');
  document.getElementById('yearSelect').innerHTML=yOpts; document.getElementById('reportYear').innerHTML=yOpts;
  const mOpts=Array.from({length:12},(_,m)=>`<option value="${m}" ${m===selectedMonth?'selected':''}>${monthLabel(selectedYear,m)}</option>`).join('');
  document.getElementById('monthSelect').innerHTML=mOpts; document.getElementById('reportMonth').innerHTML=mOpts;
  document.getElementById('periodCaption').textContent=`${monthLabel(selectedYear,selectedMonth)} ${selectedYear} — your selected month at a glance`;
  document.getElementById('categoryPeriodText').textContent=`${monthLabel(selectedYear,selectedMonth)} ${selectedYear}`;
  document.getElementById('incomeMeta').textContent=`${monthLabel(selectedYear,selectedMonth)} ${selectedYear}`;
  document.getElementById('expenseMeta').textContent=`${monthLabel(selectedYear,selectedMonth)} ${selectedYear}`;
}
function renderDashboardStats(){
  const inc=sum(filteredMonth('income')),exp=sum(filteredMonth('expense')),surplus=inc-exp,sav=sum(state.goals,'saved');
  const due=sum(filteredMonth('people').filter(x=>x.status==='Due'));
  const rate=inc?Math.max(0,Math.min(100,Math.round(surplus/inc*100))):0;
  const activity=filteredMonth('income').length+filteredMonth('expense').length;
  document.getElementById('totalIncome').textContent=money(inc); document.getElementById('totalExpense').textContent=money(exp); document.getElementById('balance').textContent=money(surplus); document.getElementById('totalSavings').textContent=money(sav);
  document.getElementById('savingsRate').textContent=`Savings rate ${rate}%`;
  document.getElementById('goalMeta').textContent=`${state.goals.length} active goal${state.goals.length===1?'':'s'}`;
  const put=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value};
  put('execNetFlow',money(surplus));put('execNetMeta',inc?(`${surplus>=0?'Positive':'Negative'} cash flow · ${money(inc)} income`):'Add income to start tracking');
  put('execSavingsRate',rate+'%');put('execSavingsMeta',inc?(`${money(Math.max(0,surplus))} retained this month`):'No income recorded yet');
  const meter=document.getElementById('execSavingsMeter');if(meter)meter.style.width=rate+'%';
  put('execDue',money(due));put('execDueMeta',due? 'Needs follow-up':'No outstanding payments recorded');
  put('execActivity',String(activity));put('execActivityMeta',`${filteredMonth('income').length} income · ${filteredMonth('expense').length} expense records`);
}
function renderTopCategories(){
  const cats={};filteredMonth('expense').forEach(x=>cats[x.category]=(cats[x.category]||0)+Number(x.amount||0));
  const list=Object.entries(cats).sort((a,b)=>b[1]-a[1]).slice(0,5),max=list[0]?.[1]||1;
  document.getElementById('topCategories').innerHTML=list.length?list.map(([k,v],i)=>`<div class="category-row"><div class="category-rank">${i+1}</div><div class="category-main"><div><b>${esc(k)}</b><span>${Math.round(v/sum(filteredMonth('expense'))*100)||0}%</span></div><div class="category-bar"><i style="width:${v/max*100}%"></i></div></div><strong>${money(v)}</strong></div>`).join(''):empty('No spending in this month.','Select another month or add an expense.');
}
function renderCharts(){
  const range=Number(document.getElementById('rangeSelect').value||12),months=[];let y=selectedYear,m=selectedMonth;
  for(let i=range-1;i>=0;i--){const d=new Date(y,m-i,1);months.push(`${d.getFullYear()}-${pad(d.getMonth()+1)}`)}
  const labels=months.map(k=>{const [yy,mm]=k.split('-').map(Number);return `${monthLabel(yy,mm-1,true)} ${String(yy).slice(-2)}`});
  const inc=months.map(k=>sum(state.income.filter(x=>String(x.date).startsWith(k)))),exp=months.map(k=>sum(state.expense.filter(x=>String(x.date).startsWith(k))));
  if(cashChart)cashChart.destroy();cashChart=new Chart(document.getElementById('cashflowChart'),{type:'line',data:{labels,datasets:[{label:'Income',data:inc,tension:.35,borderWidth:3,pointRadius:3},{label:'Expense',data:exp,tension:.35,borderWidth:3,pointRadius:3}]},options:{responsive:true,maintainAspectRatio:false,interaction:{mode:'index',intersect:false},plugins:{legend:{position:'bottom'},tooltip:{callbacks:{label:c=>`${c.dataset.label}: ${money(c.raw)}`}}},scales:{y:{beginAtZero:true,ticks:{callback:v=>money(v).replace('BDT','৳')}},x:{grid:{display:false}}}}});
  const cats={};filteredMonth('expense').forEach(x=>cats[x.category]=(cats[x.category]||0)+Number(x.amount||0));const labels2=Object.keys(cats),data2=Object.values(cats);
  if(expChart)expChart.destroy();expChart=new Chart(document.getElementById('expenseChart'),{type:'doughnut',data:{labels:labels2.length?labels2:['No expenses'],datasets:[{data:data2.length?data2:[1],borderWidth:3}]},options:{responsive:true,maintainAspectRatio:false,cutout:'68%',plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>labels2.length?`${c.label}: ${money(c.raw)}`:'No expenses'}}}}});
  document.getElementById('chartPeriodText').textContent=`${range} months ending ${monthLabel(selectedYear,selectedMonth)}`;
  document.getElementById('categoryLegend').innerHTML=labels2.length?labels2.map((x,i)=>`<span><i style="--i:${i}"></i>${esc(x)} <b>${money(data2[i])}</b></span>`).join(''):empty('No category data','There are no expenses for this month.');
}

function renderInsights(){
  const el=document.getElementById('insightStrip'); if(!el)return;
  const inc=sum(filteredMonth('income')), exp=sum(filteredMonth('expense')), net=inc-exp;
  const expenses=filteredMonth('expense');
  const cats={}; expenses.forEach(x=>cats[x.category]=(cats[x.category]||0)+Number(x.amount||0));
  const top=Object.entries(cats).sort((a,b)=>b[1]-a[1])[0];
  const due=sum(filteredMonth('people').filter(x=>x.status==='Due'));
  const savingsRate=inc?Math.max(0,Math.round(net/inc*100)):0;
  let title='Your monthly insight', text='Add a few transactions to unlock personalized insights.';
  let tone='neutral', icon='✦';
  if(inc&&exp>inc){title='Spending is above income';text=`You spent ${money(exp-inc)} more than you earned this month. Review your top categories before adding new spending.`;tone='danger';icon='!';}
  else if(top&&inc&&top[1]/Math.max(exp,1)>.35){title=`${top[0]} is your biggest spend`;text=`${money(top[1])} went to ${top[0]} this month. A small reduction here could improve your savings rate.`;tone='warn';icon='↘';}
  else if(inc&&savingsRate>=25){title='Strong savings month';text=`You are keeping ${savingsRate}% of income after expenses. Keep this rhythm going.`;tone='good';icon='✓';}
  else if(due>0){title='Payment reminder';text=`You have ${money(due)} marked as due. Clearing it can improve your financial health score.`;tone='warn';icon='!';}
  else if(inc){title='You are on track';text=`Your current surplus is ${money(net)} with a ${savingsRate}% savings rate. Keep expenses intentional.`;tone='good';icon='✓';}
  el.innerHTML=`<div class="insight-icon ${tone}">${icon}</div><div><b>${esc(title)}</b><p>${esc(text)}</p></div><span class="insight-period">${monthLabel(selectedYear,selectedMonth)} ${selectedYear}</span>`;
}
function allTransactions(){return [...state.income.map(x=>({...x,type:'Income',display:x.source||'Income'})),...state.expense.map(x=>({...x,type:'Expense',display:x.category||'Expense'})),...state.people.map(x=>({...x,type:'Payment',display:x.person||'Payment',note:x.reason||x.note||''}))].sort((a,b)=>String(b.date).localeCompare(String(a.date)));}
function csvEscape(v){return `"${String(v??'').replace(/"/g,'""')}"`;}
function exportCSV(rows=allTransactions(),filename='rizik-finance-report.csv'){
  const head=['Date','Type','Source / Person / Category','Amount','Status','Note'];
  const body=rows.map(r=>[r.date,r.type,r.display,r.amount,r.status||'',r.note||''].map(csvEscape).join(','));
  const blob=new Blob([[head.map(csvEscape).join(','),...body].join('\n')],{type:'text/csv;charset=utf-8;'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
function filterReportList(){
  const q=(document.getElementById('reportSearch')?.value||'').trim().toLowerCase();
  const type=document.getElementById('reportTypeFilter')?.value||'all';
  const rows=allTransactions().filter(r=>(type==='all'||r.type===type)&&(!q||[r.date,r.type,r.display,r.note,r.status].join(' ').toLowerCase().includes(q))).slice(0,200);
  document.getElementById('reportCount').textContent=`Showing ${rows.length} matching record${rows.length===1?'':'s'}`;
  document.getElementById('reportList').innerHTML=rows.length?table(rows,[['date','Date'],['type','Type'],['display','Source / Person'],['amount','Amount'],['note','Details']],'transaction'):empty('No matching transactions','Try another search or filter.');
}
function renderReports(){
  const mode=document.getElementById('reportMode').value;const y=Number(document.getElementById('reportYear').value||selectedYear),m=Number(document.getElementById('reportMonth').value||selectedMonth);let key=mode==='daily'?today:mode==='monthly'?monthKey(y,m):String(y);
  const inc=sum(state.income.filter(x=>String(x.date).startsWith(key))),exp=sum(state.expense.filter(x=>String(x.date).startsWith(key))),net=inc-exp,due=sum(state.people.filter(x=>String(x.date).startsWith(key)&&x.status==='Due'));
  document.getElementById('reportSummary').innerHTML=[['Income',inc,'↗'],['Expense',exp,'↘'],['Savings / Net',net,'◆'],['Due payments',due,'!']].map(x=>`<div class="report-box"><span class="report-icon">${x[2]}</span><span class="eyebrow">${x[0]}</span><b>${money(x[1])}</b></div>`).join('');
  filterReportList();
}

function updateCloudUI(){
  const u=window.rfUserEmail||'';const el=document.getElementById('cloudStatus');
  el.textContent=!cloudConnected?'Local mode':u?`Cloud: ${u}`:'Cloud: Signed out';document.getElementById('authBtn').textContent=u?'Sign out':'Sign in';
  const name=profile.full_name|| (u?u.split('@')[0]:'Guest mode');document.getElementById('welcomeLine').textContent=u?`Welcome back, ${name}. Your money, clearly organized.`:'Your money, clearly organized.'; document.getElementById('userName').textContent=name;document.getElementById('profileCardName').textContent=u?(name==='Guest mode'?'Your profile':name):'Sign in to your profile';document.getElementById('userEmailSide').textContent=u||'Local demo';
  const av=document.getElementById('userAvatar'); if(av){if(profile.avatar_url)av.innerHTML=`<img src="${esc(profile.avatar_url)}" alt="Profile">`;else av.textContent=(name||'R').trim().charAt(0).toUpperCase();}
}
function renderProfile(){
  document.getElementById('profileName').value=profile.full_name||'';document.getElementById('profilePhone').value=profile.phone||'';document.getElementById('profileEmail').value=window.rfUserEmail||'';
  const p=document.getElementById('profilePreview');if(p){if(profile.avatar_url)p.innerHTML=`<img src="${esc(profile.avatar_url)}" alt="Profile picture">`;else p.textContent=(profile.full_name||window.rfUserEmail||'R').trim().charAt(0).toUpperCase();}
}
function savingsCoachData(){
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

function renderAdvancedAnalytics(){
  const keys=[];for(let i=5;i>=0;i--){const d=new Date(selectedYear,selectedMonth-i,1);keys.push(monthKey(d.getFullYear(),d.getMonth()));}
  const rows=keys.map(k=>({key:k,inc:sum(state.income.filter(x=>String(x.date||'').startsWith(k))),exp:sum(state.expense.filter(x=>String(x.date||'').startsWith(k)))}));
  const avg=field=>rows.reduce((n,r)=>n+r[field],0)/Math.max(1,rows.length);
  const peak=[...rows].sort((a,b)=>b.exp-a.exp)[0];
  const set=(id,value)=>{const el=document.getElementById(id);if(el)el.textContent=value;};
  set('analyticsAvgIncome',money(avg('inc')));set('analyticsAvgExpense',money(avg('exp')));set('analyticsAvgSavings',money(avg('inc')-avg('exp')));
  set('analyticsPeakMonth',peak&&peak.exp?monthLabel(Number(peak.key.slice(0,4)),Number(peak.key.slice(5,7))-1,true)+' '+peak.key.slice(2,4):'—');
  set('analyticsPeakAmount',peak&&peak.exp?money(peak.exp)+' spent':'No expense records');
  const host=document.getElementById('analyticsMonthlyBars');if(!host)return;
  const max=Math.max(1,...rows.flatMap(r=>[r.inc,r.exp]));
  host.innerHTML=rows.map(r=>{const [y,m]=r.key.split('-').map(Number);return '<div class="analytics-month"><div class="analytics-month-label">'+monthLabel(y,m-1,true)+'</div><div class="analytics-bars"><i class="income-bar" style="width:'+Math.max(0,r.inc/max*100)+'%"></i><i class="expense-bar" style="width:'+Math.max(0,r.exp/max*100)+'%"></i></div><div class="analytics-month-values"><span>In '+money(r.inc)+'</span><span>Out '+money(r.exp)+'</span><b class="'+(r.inc-r.exp<0?'negative':'positive')+'">'+money(r.inc-r.exp)+'</b></div></div>';}).join('');
}
function render(){renderAdvancedAnalytics();populatePeriods();renderDashboardStats();renderScore();renderTables();renderGoals();renderReports();renderCharts();renderTopCategories();renderInsights();renderSavingsCoach();updateCloudUI();renderProfile();}
async function refreshData(){if(cloudMode&&cloudConnected&&window.rfUserEmail){const loaded=await rfLoadData();state=loaded.data||loaded;profile=await rfLoadProfile();}else{state=JSON.parse(localStorage.getItem(KEY)||'null')||localDemo();profile=JSON.parse(localStorage.getItem(KEY+'-profile')||'null')||{full_name:'',phone:'',avatar_url:''};}render();}
function go(page){document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===page));document.querySelectorAll('.nav-btn').forEach(b=>b.classList.toggle('active',b.dataset.page===page));document.getElementById('pageTitle').textContent=page==='people'?'People / Payments':page==='savings'?'Savings Goals':page==='profile'?'My Profile':page[0].toUpperCase()+page.slice(1);document.getElementById('sidebar').classList.remove('open');window.scrollTo({top:0,behavior:'smooth'});}
function formData(form){return Object.fromEntries(new FormData(form).entries());}
function showAuth(open=true){document.getElementById('authModal').style.display=open?'flex':'none';if(open)document.querySelector('#authForm input[name=email]').focus();}
async function addCloudOrLocal(type,x){if(cloudMode&&cloudConnected){if(!window.rfUserEmail){showAuth(true);throw new Error('Please sign in to save data to the cloud.')}await rfInsertTransaction(type,x)}else{const k=type==='income'?'income':type==='expense'?'expense':'people';state[k].push({...x,id:Date.now(),amount:Number(x.amount)});localStorage.setItem(KEY,JSON.stringify(state));}}
function setTheme(){document.body.classList.toggle('dark',theme==='dark');document.getElementById('themeBtn').textContent=theme==='dark'?'☀':'☾';localStorage.setItem('rizik-theme',theme);}
function transactionById(kind,id){return state[kind]?.find(x=>String(x.id)===String(id));}
function openEditTransaction(kind,id){const r=transactionById(kind,id);if(!r)return;const isIncome=kind==='income', isExpense=kind==='expense';
  const body=isIncome?`<form id="editTransactionForm" class="modal-form"><label>Date<input type="date" name="date" value="${esc(r.date)}" required></label><label>Source<input name="source" value="${esc(r.source)}" required></label><label>Amount<input type="number" name="amount" min="0" step="0.01" value="${Number(r.amount)}" required></label><label>Note<input name="note" value="${esc(r.note||'')}"></label><button class="primary">Save changes</button></form>`:isExpense?`<form id="editTransactionForm" class="modal-form"><label>Date<input type="date" name="date" value="${esc(r.date)}" required></label><label>Category<select name="category">${['Food','Transport','Home','Bills','Shopping','Family','Health','Education','Other'].map(x=>`<option ${x===r.category?'selected':''}>${x}</option>`).join('')}</select></label><label>Amount<input type="number" name="amount" min="0" step="0.01" value="${Number(r.amount)}" required></label><label>Purpose / details<input name="note" value="${esc(r.note||'')}"></label><button class="primary">Save changes</button></form>`:`<form id="editTransactionForm" class="modal-form"><label>Date<input type="date" name="date" value="${esc(r.date)}" required></label><label>Person<input name="person" value="${esc(r.person||'')}" required></label><label>Amount<input type="number" name="amount" min="0" step="0.01" value="${Number(r.amount)}" required></label><label>Reason<input name="reason" value="${esc(r.reason||'')}"></label><label>Status<select name="status">${['Paid','Due','Returned'].map(x=>`<option ${x===r.status?'selected':''}>${x}</option>`).join('')}</select></label><button class="primary">Save changes</button></form>`;
  openModal('Edit record',body);
  document.getElementById('editTransactionForm').onsubmit=async e=>{e.preventDefault();try{const patch=formData(e.target);patch.amount=Number(patch.amount);if(cloudMode&&cloudConnected)await rfUpdateTransaction(id,patch);else{Object.assign(r,patch);localStorage.setItem(KEY,JSON.stringify(state));}closeModal();await refreshData();}catch(err){alert(err.message||err)}};
}
function openEditGoal(id){const g=state.goals.find(x=>String(x.id)===String(id));if(!g)return;openModal('Edit savings goal',`<form id="editGoalForm" class="modal-form"><label>Goal name<input name="name" value="${esc(g.name)}" required></label><label>Target<input type="number" name="target" min="1" step="0.01" value="${Number(g.target)}" required></label><label>Deadline<input type="date" name="deadline" value="${esc(g.deadline||'')}"></label><button class="primary">Save changes</button></form>`);document.getElementById('editGoalForm').onsubmit=async e=>{e.preventDefault();try{const p=formData(e.target);p.target=Number(p.target);if(cloudMode&&cloudConnected)await rfUpdateGoal(id,p);else{Object.assign(g,p);localStorage.setItem(KEY,JSON.stringify(state));}closeModal();await refreshData();}catch(err){alert(err.message||err)}};}
function openModal(title,body){document.getElementById('genericModal').innerHTML=`<div class="generic-card"><button class="modal-x" id="genericClose">×</button><div class="eyebrow">RIZIK FINANCE</div><h2>${esc(title)}</h2>${body}</div>`;document.getElementById('genericModal').style.display='flex';document.getElementById('genericClose').onclick=closeModal;}
function closeModal(){document.getElementById('genericModal').style.display='none';}
async function saveProfile(){if(!window.rfUserEmail){showAuth(true);return;}const p={full_name:document.getElementById('profileName').value.trim(),phone:document.getElementById('profilePhone').value.trim()};try{if(cloudMode&&cloudConnected)profile=await rfUpsertProfile(p);else{profile={...profile,...p};localStorage.setItem(KEY+'-profile',JSON.stringify(profile));}render();alert('Profile updated successfully.');}catch(e){alert(e.message||e)}}
async function uploadAvatar(file){if(!file)return;if(!window.rfUserEmail){showAuth(true);return;}if(!/^image\/(png|jpe?g|webp)$/i.test(file.type)){alert('Please choose a JPG, PNG or WEBP image.');return;}if(file.size>3*1024*1024){alert('Profile picture must be under 3 MB.');return;}try{const url=await rfUploadAvatar(file);profile=await rfUpsertProfile({avatar_url:url});render();alert('Profile picture updated.');}catch(e){alert(e.message||e)}}
async function installApp(){
  if(deferredInstallPrompt){deferredInstallPrompt.prompt();deferredInstallPrompt=null;return;}
  const standalone=window.matchMedia?.('(display-mode: standalone)').matches||window.navigator.standalone;
  if(standalone){alert('Rizik Finance is already installed on this device.');return;}
  const ua=navigator.userAgent||'';
  if(/iPhone|iPad|iPod/i.test(ua)){alert('iPhone/iPad: tap Share ⬆ in Safari, then choose “Add to Home Screen”.');return;}
  if(/Android/i.test(ua)){alert('Android: open Chrome menu ⋮ and choose “Install app” or “Add to Home screen”.');return;}
  alert('Chrome/Edge: use the Install icon in the address bar or open the browser menu → Install Rizik Finance.');
}

document.addEventListener('DOMContentLoaded',async()=>{
  document.body.classList.toggle('dark',theme==='dark');
  const authHtml=`<div id="authModal" class="modal"><div class="auth-card"><button class="modal-x" id="closeAuth">×</button><div class="auth-logo">৳</div><div class="eyebrow">RIZIK FINANCE CLOUD</div><h2 id="authTitle">Sign in</h2><p id="authMsg">Use your email and password to access your private cloud data.</p><form id="authForm"><label>Email<input type="email" name="email" placeholder="you@example.com" required></label><label>Password<input type="password" name="password" placeholder="6+ characters" minlength="6" required></label><button class="primary" id="authSubmit">Sign in</button></form><button class="link-btn" id="authSwitch">Create an account</button><div id="authError" class="auth-error"></div></div></div>`;
  document.body.insertAdjacentHTML('beforeend',authHtml); document.body.insertAdjacentHTML('beforeend','<div id="genericModal" class="modal"></div>');
  await rfInitCloud();cloudConnected=!!window.RIZIK_SUPABASE_URL&&!!window.RIZIK_SUPABASE_PUBLISHABLE_KEY&&!!window.supabase;window.rfUserEmail=typeof rfUser!=='undefined'&&rfUser?rfUser.email:'';
  if(cloudConnected&&rfUser){window.rfUserEmail=rfUser.email;await refreshData()}else{state=localDemo();render();}
  window.addEventListener('rizik-auth-changed',async e=>{window.rfUserEmail=e.detail?.email||'';if(e.detail){cloudMode=true;await refreshData()}else{state={income:[],expense:[],people:[],goals:[]};profile={full_name:'',phone:'',avatar_url:''};render();}});
  document.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>go(b.dataset.page)));
  document.getElementById('yearSelect').onchange=e=>{selectedYear=Number(e.target.value);render();};
  document.getElementById('globalSearch').oninput=e=>{const q=e.target.value.trim();if(q){go('reports');const rs=document.getElementById('reportSearch');rs.value=q;filterReportList();}};document.getElementById('reportSearch').oninput=filterReportList;document.getElementById('reportTypeFilter').onchange=filterReportList;document.getElementById('exportCsvBtn').onclick=()=>exportCSV(allTransactions().filter(r=>String(r.date).startsWith(selectedKey())),`rizik-${selectedKey()}.csv`);document.getElementById('exportReportBtn').onclick=()=>exportCSV();document.getElementById('printReportBtn').onclick=()=>window.print();document.getElementById('aboutBtn').onclick=()=>openModal('About Rizik Finance',`<div class="about-copy"><p>Rizik Finance is a private personal money manager for income, expenses, people payments and savings goals.</p><div class="feature-grid"><span>☁ Cloud sync</span><span>🔐 Private accounts</span><span>📊 Smart insights</span><span>📱 Installable app</span></div></div>`);document.getElementById('privacyBtn').onclick=()=>openModal('Privacy',`<div class="about-copy"><p>Your financial records are tied to your signed-in account. Database access is protected with Supabase Row Level Security so each user can manage only their own rows.</p><p class="muted-note">Profile photos are stored separately in Supabase Storage.</p></div>`);document.getElementById('monthSelect').onchange=e=>{selectedMonth=Number(e.target.value);render();};document.getElementById('rangeSelect').onchange=renderCharts;
  document.getElementById('reportYear').onchange=e=>{selectedYear=Number(e.target.value);render();};document.getElementById('reportMonth').onchange=e=>{selectedMonth=Number(e.target.value);render();};document.getElementById('reportMode').onchange=renderReports;
  document.getElementById('themeBtn').onclick=()=>{theme=theme==='dark'?'light':'dark';setTheme();};
  const sidebar=document.getElementById('sidebar'), sidebarBackdrop=document.getElementById('sidebarBackdrop');
  const closeMobileNav=()=>{sidebar.classList.remove('open');document.body.classList.remove('nav-open');};
  document.getElementById('menuBtn').onclick=()=>{sidebar.classList.toggle('open');document.body.classList.toggle('nav-open',sidebar.classList.contains('open'));};
  sidebarBackdrop.onclick=closeMobileNav;
  document.querySelectorAll('#nav .nav-btn, #userChip').forEach(b=>b.addEventListener('click',closeMobileNav));
  window.addEventListener('resize',()=>{if(window.innerWidth>720)closeMobileNav();});
  document.getElementById('incomeFocus').onclick=()=>document.querySelector('#incomeForm input[name=source]').focus();document.getElementById('expenseFocus').onclick=()=>document.querySelector('#expenseForm input[name=amount]').focus();
  document.getElementById('incomeForm').onsubmit=async e=>{e.preventDefault();try{await addCloudOrLocal('income',formData(e.target));e.target.reset();e.target.date.value=today;await refreshData();alert('Income added successfully.');}catch(err){alert(err.message||err)}};
  document.getElementById('expenseForm').onsubmit=async e=>{e.preventDefault();try{await addCloudOrLocal('expense',formData(e.target));e.target.reset();e.target.date.value=today;await refreshData();alert('Expense added successfully.');}catch(err){alert(err.message||err)}};
  document.getElementById('peopleForm').onsubmit=async e=>{e.preventDefault();try{await addCloudOrLocal('people',formData(e.target));e.target.reset();e.target.date.value=today;await refreshData();alert('Payment record added.');}catch(err){alert(err.message||err)}};
  document.getElementById('goalForm').onsubmit=async e=>{e.preventDefault();const x=formData(e.target);try{if(cloudMode&&cloudConnected){if(!window.rfUserEmail){showAuth(true);throw new Error('Please sign in first.')}await rfInsertGoal(x)}else{state.goals.push({...x,id:Date.now(),target:Number(x.target),saved:Number(x.saved||0)});localStorage.setItem(KEY,JSON.stringify(state));}e.target.reset();await refreshData();alert('Savings goal created.');}catch(err){alert(err.message||err)}};
  document.getElementById('profileForm').onsubmit=e=>{e.preventDefault();saveProfile();};document.getElementById('avatarInput').onchange=e=>uploadAvatar(e.target.files?.[0]);
  document.getElementById('profilePicBtn').onclick=()=>document.getElementById('avatarInput').click();document.getElementById('installBtn').onclick=installApp;document.getElementById('installBtnProfile').onclick=installApp;
  let signMode=true;document.getElementById('authBtn').onclick=async()=>{if(window.rfUserEmail){await rfSignOut();window.rfUserEmail='';}else showAuth(true)};document.getElementById('closeAuth').onclick=()=>showAuth(false);
  document.getElementById('authSwitch').onclick=()=>{signMode=!signMode;document.getElementById('authTitle').textContent=signMode?'Sign in':'Create account';document.getElementById('authSubmit').textContent=signMode?'Sign in':'Create account';document.getElementById('authSwitch').textContent=signMode?'Create an account':'Back to sign in';document.getElementById('authMsg').textContent=signMode?'Use your email and password to access your private cloud data.':'Create your Rizik Finance cloud account. Each email gets its own private data.';document.getElementById('authError').textContent='';};
  document.getElementById('authForm').onsubmit=async e=>{e.preventDefault();const x=formData(e.target),err=document.getElementById('authError');err.textContent='';try{const r=signMode?await rfSignIn(x.email,x.password):await rfSignUp(x.email,x.password);if(r.error)throw r.error;if(!signMode&&!r.data.session){err.textContent='Account created. Check your email to confirm, then sign in. Use the newest confirmation email.';return;}window.rfUserEmail=r.data.user?.email||x.email;showAuth(false);await refreshData();}catch(ex){err.textContent=ex.message||String(ex)}};
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstallPrompt=e;document.getElementById('installBtn').classList.add('ready');});
  window.addEventListener('appinstalled',()=>{deferredInstallPrompt=null;document.getElementById('installBtn')?.classList.remove('ready');});
  if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(reg=>reg.update()).catch(()=>{}));}
});

/* Rizik Finance v5 Pro Tools — budgets, bills, recurring, calendar, net worth, backup, family, currencies */
let proData={budgets:[],bills:[],recurring_rules:[],net_worth_items:[],family_members:[],user_settings:[]};
const currencyList=['BDT','USD','EUR','GBP','INR','AED','SAR','MYR','SGD','JPY'];
function proRows(table){return proData[table]||[]}
function selectedPeriodRows(table){return proRows(table).filter(x=>Number(x.year)===selectedYear&&Number(x.month)===selectedMonth+1)}
function avgMonthlySavings(){const keys=[];for(let i=0;i<6;i++){const d=new Date(selectedYear,selectedMonth-i,1);keys.push(monthKey(d.getFullYear(),d.getMonth()))}const vals=keys.map(k=>sum(state.income.filter(x=>String(x.date).startsWith(k)))-sum(state.expense.filter(x=>String(x.date).startsWith(k))));return vals.reduce((a,b)=>a+b,0)/Math.max(1,vals.length)}
async function loadPro(){if(cloudMode&&cloudConnected&&window.rfUserEmail){try{proData=await rfLoadProData();await processRecurring();}catch(e){console.warn('Pro data load:',e.message)}}renderProTools()}
async function processRecurring(){if(!cloudMode||!cloudConnected||!rfUserEmail)return;const todayISO=localDateString();for(const r of [...proRows('recurring_rules')]){if(!r.active||r.next_run>todayISO)continue;let next=r.next_run;let guard=0;while(next<=todayISO&&guard<24){await rfInsertTransaction(r.type,{date:next,amount:r.amount,source:r.source||r.label,category:r.category||'Recurring',note:`Recurring: ${r.label}`});const d=new Date(next+'T12:00:00');d.setMonth(d.getMonth()+1);d.setDate(Math.min(Number(r.day_of_month||1),28));next=d.toISOString().slice(0,10);guard++;}await rfUpdatePro('recurring_rules',r.id,{next_run:next});}if([...proRows('recurring_rules')].some(r=>r.active&&r.next_run<=todayISO)){proData=await rfLoadProData();}}
function proToolShell(title,desc,body){return `<div class="tool-card"><h3>${title}</h3><p>${desc}</p>${body}</div>`}
function budgetView(){const rows=selectedPeriodRows('budgets');const cats={};filteredMonth('expense').forEach(x=>cats[x.category]=(cats[x.category]||0)+Number(x.amount||0));const list=rows.map(b=>{const spent=cats[b.category]||0,pct=b.amount?Math.round(spent/b.amount*100):0;return `<div class="tool-stat"><span>${esc(b.category)}</span><b>${money(spent)} / ${money(b.amount)} <small class="${pct>=100?'danger-text':pct>=80?'muted':'success-text'}">${pct}%</small></b></div><div class="progress-line"><i style="width:${Math.min(100,pct)}%"></i></div>`}).join('');return `<div class="tool-grid two">${proToolShell('Monthly budget','Set a spending limit for each category. Rizik highlights 80% and 100% usage.',`<form id="budgetForm" class="tool-form"><label>Category<input name="category" placeholder="Food" required></label><label>Amount<input name="amount" type="number" min="1" required></label><button class="primary">＋ Save budget</button></form>`)}${proToolShell(`${monthLabel(selectedYear,selectedMonth)} budget status`,'Smart budget monitoring for the selected month.',list||empty('No budgets yet','Create Food, Transport, Bills or Shopping budgets.'))}</div>`}
function billsView(){const today=new Date();const soon=new Date();soon.setDate(soon.getDate()+14);const bills=proRows('bills');const list=bills.map(b=>{const d=new Date(b.due_date+'T12:00:00');const due=d<today?'Overdue':d<=soon?'Due soon':'Upcoming';return `<tr><td>${esc(b.name)}</td><td>${money(b.amount)} ${esc(b.currency||'BDT')}</td><td>${esc(b.due_date)}</td><td class="${due==='Overdue'?'danger-text':due==='Due soon'?'muted':'success-text'}">${due}</td><td><button class="edit" data-pro-delete="bills" data-id="${esc(b.id)}">Delete</button></td></tr>`}).join('');return `<div class="tool-grid two">${proToolShell('Bill reminder','Track due dates for Wi‑Fi, rent, credit cards, subscriptions and other bills.',`<form id="billForm" class="tool-form"><label>Bill name<input name="name" placeholder="Wi-Fi" required></label><label>Amount<input name="amount" type="number" min="0" required></label><label>Due date<input name="due_date" type="date" required></label><label>Frequency<select name="frequency"><option>once</option><option>monthly</option><option>yearly</option></select></label><label>Currency<select name="currency">${currencyList.map(c=>`<option>${c}</option>`).join('')}</select></label><button class="primary">＋ Add bill</button></form>`)}${proToolShell('Upcoming bills','Next 14 days are highlighted automatically.',bills.length?`<div class="table-wrap"><table class="tool-table"><thead><tr><th>Bill</th><th>Amount</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>${list}</tbody></table></div>`:empty('No bills yet'))}</div>`}
function recurringView(){const rows=proRows('recurring_rules');return `<div class="tool-grid two">${proToolShell('Recurring income / expense','Salary, Wi‑Fi, rent, subscriptions and other monthly records can be generated automatically.',`<form id="recurringForm" class="tool-form"><label>Type<select name="type"><option value="income">Income</option><option value="expense">Expense</option></select></label><label>Label<input name="label" placeholder="Salary / Wi-Fi" required></label><label>Amount<input name="amount" type="number" min="0" required></label><label>Day of month<input name="day_of_month" type="number" min="1" max="28" value="1" required></label><label>Category<input name="category" placeholder="Bills"></label><label>Source<input name="source" placeholder="Employer / Home"></label><label>Start date<input name="start_date" type="date" value="${today}" required></label><label>Currency<select name="currency">${currencyList.map(c=>`<option>${c}</option>`).join('')}</select></label><button class="primary">＋ Create recurring rule</button></form>`)}${proToolShell('Active rules','Rizik checks active rules when you open the app and creates missed monthly records.',rows.length?`<div class="mini-list">${rows.map(r=>`<div class="mini-row"><span><b>${esc(r.label)}</b> · ${esc(r.type)}</span><span>${money(r.amount)} · next ${esc(r.next_run)} <button class="delete" data-pro-delete="recurring_rules" data-id="${esc(r.id)}">Delete</button></span></div>`).join('')}</div>`:empty('No recurring rules'))}</div>`}
function calendarView(){const first=new Date(selectedYear,selectedMonth,1).getDay(),days=new Date(selectedYear,selectedMonth+1,0).getDate();let h=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(x=>`<div class="cal-head">${x}</div>`).join('');for(let i=0;i<first;i++)h+='<div></div>';for(let d=1;d<=days;d++){const k=`${selectedYear}-${pad(selectedMonth+1)}-${pad(d)}`,inc=sum(state.income.filter(x=>x.date===k)),exp=sum(state.expense.filter(x=>x.date===k)),cls=k===today?'today':'';h+=`<div class="cal-day ${cls}"><b>${d}</b>${inc?`<div class="in">+${money(inc)}</div>`:''}${exp?`<div class="out">−${money(exp)}</div>`:''}</div>`}return proToolShell(`${monthLabel(selectedYear,selectedMonth)} ${selectedYear} calendar`,'See exactly which days had income and spending.',`<div class="calendar">${h}</div>`)}
function netWorthView(){const assets=sum(proRows('net_worth_items').filter(x=>x.kind==='asset')),liab=sum(proRows('net_worth_items').filter(x=>x.kind==='liability')),net=assets-liab;return `<div class="tool-grid two">${proToolShell('Net worth','Track cash, bank balances, investments, property and liabilities.',`<form id="netForm" class="tool-form"><label>Name<input name="name" placeholder="Bank account" required></label><label>Type<select name="kind"><option value="asset">Asset</option><option value="liability">Liability</option></select></label><label>Amount<input name="amount" type="number" min="0" required></label><label>Currency<select name="currency">${currencyList.map(c=>`<option>${c}</option>`).join('')}</select></label><button class="primary">＋ Add item</button></form><div class="tool-stat"><span>Total assets</span><b>${money(assets)}</b></div><div class="tool-stat"><span>Total liabilities</span><b class="danger-text">${money(liab)}</b></div><div class="tool-stat"><span>Estimated net worth</span><b>${money(net)}</b></div>`)}${proToolShell('Your balance sheet','Keep a simple snapshot of what you own and owe.',proRows('net_worth_items').length?`<div class="mini-list">${proRows('net_worth_items').map(x=>`<div class="mini-row"><span>${esc(x.name)} · ${esc(x.kind)}</span><span>${money(x.amount)} ${esc(x.currency||'BDT')} <button class="delete" data-pro-delete="net_worth_items" data-id="${esc(x.id)}">Delete</button></span></div>`).join('')}</div>`:empty('No net-worth items'))}</div>`}
function backupView(){return `<div class="tool-grid two">${proToolShell('Backup & restore','Download a portable JSON backup of your Rizik data. Restore works in this browser; cloud restore is intentionally guarded.',`<div class="backup-actions"><button class="primary" id="backupBtn">Download backup</button><label class="ghost" style="padding:10px 12px;border-radius:10px;cursor:pointer">Restore backup<input id="restoreInput" type="file" accept="application/json" hidden></label></div>`)}${proToolShell('Data safety','Your cloud records remain protected by account-level Row Level Security. Keep a periodic backup before major changes.',`<div class="mini-list"><div class="mini-row"><span>Cloud sync</span><b>Protected</b></div><div class="mini-row"><span>Account isolation</span><b>Enabled</b></div><div class="mini-row"><span>Export</span><b>CSV + JSON</b></div></div>`)}</div>`}
function familyView(){const rows=proRows('family_members');return `<div class="tool-grid two">${proToolShell('Family / shared finance','Invite a trusted family member for future shared-finance workflows. Your current private data stays private.',`<form id="familyForm" class="tool-form"><label>Email<input name="member_email" type="email" placeholder="family@example.com" required></label><label>Role<select name="role"><option>viewer</option><option>editor</option></select></label><button class="primary">＋ Add invitation</button></form>`)}${proToolShell('Invitations',rows.length?`<div class="mini-list">${rows.map(x=>`<div class="mini-row"><span>${esc(x.member_email)}</span><span>${esc(x.role)} · ${esc(x.status)} <button class="delete" data-pro-delete="family_members" data-id="${esc(x.id)}">Delete</button></span></div>`).join('')}</div>`:empty('No family invitations'))}</div>`}
function savingsPlanView(){
  const s=proRows('user_settings')[0]||{savings_target:5000,savings_rate_target:20,payday:1,no_spend_target:8,emergency_target:0};
  const d=savingsCoachData();
  const noSpendCount=(()=>{const days=new Set(); filteredMonth('expense').forEach(x=>{if(Number(x.amount)>0)days.add(x.date)});return Math.max(0,new Date(selectedYear,selectedMonth+1,0).getDate()-days.size)})();
  return `<div class="tool-grid two">
  ${proToolShell('Savings Command Center','This is the heart of Rizik: save first, control daily spending, then enjoy what remains.',`<form id="savingsPlanForm" class="tool-form"><label>Monthly savings target<input name="savings_target" type="number" min="0" step="1" value="${Number(s.savings_target||0)}"></label><label>Minimum savings rate %<input name="savings_rate_target" type="number" min="0" max="100" step="1" value="${Number(s.savings_rate_target||20)}"></label><label>Payday (day of month)<input name="payday" type="number" min="1" max="31" value="${Number(s.payday||1)}"></label><label>Emergency fund target<input name="emergency_target" type="number" min="0" step="1" value="${Number(s.emergency_target||0)}"></label><label>No-spend days target / month<input name="no_spend_target" type="number" min="0" max="31" value="${Number(s.no_spend_target||8)}"></label><button class="primary">Save my savings plan</button></form>`)}
  ${proToolShell('Today’s money rule','A simple rule you can follow without calculating every purchase.',`<div class="big-rule"><b>${money(d.safeDaily)}</b><span>safe daily spending ceiling</span><small>Save ${money(d.planned)} before increasing discretionary spending.</small></div><div class="mini-list"><div class="mini-row"><span>Month surplus</span><b>${money(d.surplus)}</b></div><div class="mini-row"><span>Planned saving</span><b>${money(d.planned)}</b></div><div class="mini-row"><span>No-spend days detected</span><b>${noSpendCount}</b></div></div>`)}
  ${proToolShell('Leak detector','Rizik looks at your largest categories and gives you one realistic cut target.',d.leaks.map(([c,v])=>`<div class="tool-stat"><span>${esc(c)}</span><b>${money(v)} <small>• cut 10% = ${money(v*.1)} saved</small></b></div>`).join('')||empty('No expense data','Add expenses to activate the leak detector.'))}
  ${proToolShell('Savings ladder','Build your safety net in stages instead of chasing a random number.',`<div class="ladder"><div><b>01</b><span>Starter buffer</span><strong>${money(Math.max(10000,d.inc*0.25))}</strong></div><div><b>02</b><span>1 month essentials</span><strong>${money(Math.max(0,d.exp))}</strong></div><div><b>03</b><span>3 month safety net</span><strong>${money(Math.max(0,d.exp*3))}</strong></div></div><small class="muted-note">These are planning benchmarks, not financial advice. Adjust them to your real needs.</small>`)}
  </div>`;
}

function settingsView(){const s=proRows('user_settings')[0]||{base_currency:'BDT',notifications:true,budget_alerts:true};return `<div class="tool-grid two">${proToolShell('Currency & notifications','Choose your preferred base currency and notification preferences.',`<form id="settingsForm" class="tool-form"><label>Base currency<select name="base_currency">${currencyList.map(c=>`<option ${c===(s.base_currency||'BDT')?'selected':''}>${c}</option>`).join('')}</select></label><label>Budget alerts<label class="switch"><input name="budget_alerts" type="checkbox" ${s.budget_alerts!==false?'checked':''}><span class="slider"></span></label></label><label>Notifications<label class="switch"><input name="notifications" type="checkbox" ${s.notifications!==false?'checked':''}><span class="slider"></span></label></label><button class="primary">Save settings</button></form>`)}${proToolShell('Future-ready platform','Rizik is structured for online deployment, PWA installation, family finance, multi-currency records and a future admin console.',`<div class="mini-list"><div class="mini-row"><span>Supported record currencies</span><b>${currencyList.join(' · ')}</b></div><div class="mini-row"><span>App installation</span><b>Android · iPhone · PC · Mac</b></div><div class="mini-row"><span>Deployment</span><b>HTTPS + custom domain ready</b></div></div>`)}</div>`}
function renderProTools(tool='budget'){const el=document.getElementById('toolContent');if(!el)return;const views={budget:budgetView,savings:savingsPlanView,bills:billsView,recurring:recurringView,calendar:calendarView,networth:netWorthView,backup:backupView,family:familyView,settings:settingsView};el.innerHTML=(views[tool]||budgetView)();el.dataset.tool=tool;wirePro(tool)}
async function wirePro(tool){document.querySelectorAll('.tool-tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.tool-tab').forEach(x=>x.classList.remove('active'));b.classList.add('active');renderProTools(b.dataset.tool)});document.querySelectorAll('[data-pro-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this item?'))return;try{await rfDeletePro(b.dataset.proDelete,b.dataset.id);proData=await rfLoadProData();renderProTools(tool)}catch(e){alert(e.message)}});
const formMap={budget:'budgetForm',savings:'savingsPlanForm',bills:'billForm',recurring:'recurringForm',networth:'netForm',family:'familyForm',settings:'settingsForm'};const fid=formMap[tool];const f=fid&&document.getElementById(fid);if(f)f.onsubmit=async e=>{e.preventDefault();const x=formData(f);try{if(tool==='budget')x.year=selectedYear,x.month=selectedMonth+1,x.amount=Number(x.amount);if(tool==='savings'){const old=proRows('user_settings')[0];const patch={savings_target:Number(x.savings_target||0),savings_rate_target:Number(x.savings_rate_target||20),payday:Number(x.payday||1),emergency_target:Number(x.emergency_target||0),no_spend_target:Number(x.no_spend_target||8),updated_at:new Date().toISOString()};if(old)await rfUpdatePro('user_settings',old.id,patch);else await rfInsertPro('user_settings',patch);proData=await rfLoadProData();renderProTools(tool);render();return;}if(tool==='bills')x.amount=Number(x.amount);if(tool==='recurring'){x.amount=Number(x.amount);x.day_of_month=Number(x.day_of_month);x.next_run=x.start_date;}if(tool==='networth')x.amount=Number(x.amount);if(tool==='settings'){const old=proRows('user_settings')[0];if(old)await rfUpdatePro('user_settings',old.id,{base_currency:x.base_currency,notifications:!!x.notifications,budget_alerts:!!x.budget_alerts,updated_at:new Date().toISOString()});else await rfInsertPro('user_settings',x);proData=await rfLoadProData();renderProTools(tool);return;}await rfInsertPro({budget:'budgets',bills:'bills',recurring:'recurring_rules',networth:'net_worth_items',family:'family_members'}[tool],x);proData=await rfLoadProData();renderProTools(tool);await refreshData();}catch(err){alert(err.message||err)}};
if(tool==='backup'){document.getElementById('backupBtn')?.addEventListener('click',()=>{const payload={version:8,exported_at:new Date().toISOString(),state,profile,proData};const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`rizik-finance-backup-${today}.json`;a.click();URL.revokeObjectURL(a.href)});document.getElementById('restoreInput')?.addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!confirm('Restore this backup in the current browser? This replaces local demo data only.'))return;state=data.state||state;profile=data.profile||profile;localStorage.setItem(KEY,JSON.stringify(state));localStorage.setItem('rizik-profile',JSON.stringify(profile));render();alert('Backup restored locally. Cloud data was not overwritten.')}catch(err){alert('Invalid backup file.')}})}}
async function pdfReport(){const js=window.jspdf?.jsPDF;if(!js){alert('PDF library is still loading. Please try again.');return}const doc=new js();doc.setFontSize(20);doc.text('Rizik Finance',20,20);doc.setFontSize(11);doc.text(`${monthLabel(selectedYear,selectedMonth)} ${selectedYear} financial report`,20,29);const inc=sum(filteredMonth('income')),exp=sum(filteredMonth('expense')),net=inc-exp;doc.text(`Income: BDT ${inc.toFixed(0)}`,20,45);doc.text(`Expense: BDT ${exp.toFixed(0)}`,20,53);doc.text(`Savings / Net: BDT ${net.toFixed(0)}`,20,61);let y=76;allTransactions().filter(r=>String(r.date).startsWith(selectedKey())).slice(0,25).forEach(r=>{doc.text(`${r.date}  ${r.type}  ${String(r.display).slice(0,25)}  BDT ${Number(r.amount||0).toFixed(0)}`,20,y);y+=7;if(y>280){doc.addPage();y=20}});doc.save(`rizik-${selectedKey()}-report.pdf`)}

// Enhance savings cards with a simple forecast based on six-month average surplus.
const _rizikRenderGoals=renderGoals;renderGoals=function(){_rizikRenderGoals();const avg=avgMonthlySavings();document.querySelectorAll('.goal').forEach((el,i)=>{const g=state.goals[i];if(!g)return;const remaining=Math.max(0,Number(g.target)-Number(g.saved));const months=avg>0?Math.ceil(remaining/avg):null;const f=el.querySelector('.deadline')||el.querySelector('.goal-meta');const box=document.createElement('div');box.className='forecast';box.style.marginTop='10px';box.innerHTML=months?`<b>Forecast</b><br><span class="muted">At your recent average savings, about ${months} month${months===1?'':'s'} to goal.</span>`:`<b>Forecast</b><br><span class="muted">Add more monthly savings data to estimate your goal date.</span>`;el.appendChild(box)})};

window.addEventListener('rizik-auth-changed',()=>setTimeout(loadPro,250));
window.addEventListener('load',()=>setTimeout(()=>{loadPro();const p=document.getElementById('pdfReportBtn');if(p)p.onclick=pdfReport},500));
