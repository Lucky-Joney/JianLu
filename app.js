'use strict';
const APP_VERSION='2.0.5';
const DEFAULT_SALARY_DIVISOR=28;
const KEY=jianluKey;
const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt=n=>'¥'+Number(n||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const pad=n=>String(n).padStart(2,'0');
function localDate(d=new Date()){return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`}
const currentDate=new Date();
const today=localDate(currentDate),currentMonth=today.slice(0,7);
const homeDate=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric'}).format(currentDate);
const homeWeekday=new Intl.DateTimeFormat('zh-CN',{weekday:'long'}).format(currentDate);
const shifts=[
  {id:'morning',label:'上午',start:'08:00',end:'12:00'},
  {id:'afternoon',label:'下午',start:'14:00',end:'18:00'},
  {id:'half',label:'晚间半班',start:'19:00',end:'21:00'},
  {id:'full',label:'晚间一班',start:'19:00',end:'23:00'}
];
const validTime=value=>typeof value==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
function readSchedule(schedule){
  return Object.fromEntries(shifts.map(({id,start,end})=>{
    const entry=schedule?.[id];
    return [id,validTime(entry?.start)&&validTime(entry?.end)&&entry.start!==entry.end
      ? {start:entry.start,end:entry.end}
      : {start,end}];
  }));
}
const defaults=()=>({
  attendance:{},schedule:readSchedule(),
  salary:{base:0,allowance:0,otherAllowance:0,nightFullFactor:1,nightHalfFactor:.5,unusedRestFactor:1,paidRestDays:2,divisor:DEFAULT_SALARY_DIVISOR},
  preferences:{title:'简录',theme:'light',motion:true},settlements:{},logs:[],places:[],parts:[]
});
function readData(){
  const initial=defaults();
  try{
    const data=JSON.parse(localStorage.getItem(KEY)||'null');
    if(!data||typeof data!=='object'||Array.isArray(data))return initial;
    const saved=data.preferences;
    return {
      ...initial,...data,
      schedule:readSchedule(data.schedule),
      salary:{...initial.salary,...(data.salary||{})},
      preferences:{
        title:typeof saved?.title==='string'&&saved.title.trim()?saved.title.trim().slice(0,16):initial.preferences.title,
        theme:saved?.theme==='dark'?'dark':'light',
        motion:saved?.motion!==false
      },
      attendance:data.attendance||{},logs:data.logs||[],parts:Array.isArray(data.parts)?data.parts:[]
    };
  }catch{return initial}
}
let db=readData();let page='home',tab='',month=currentMonth,selectedDate=today,editLogId=null,photoDraft=[],logSearch='';
const modules={
  expense:{name:'费用管理',icon:'receipt',tabs:[]},
  attendance:{name:'考勤管理',icon:'calendar',tabs:['日历','登记','统计','设置']},
  salary:{name:'工资管理',icon:'wallet',tabs:['概览','明细','历史','设置']},
  logs:{name:'工作日志',icon:'notebook',tabs:['日志','新增','查询','设置']},
  parts:{name:'拆机配件',icon:'component',tabs:['库存','订单','已售','分成']}
};
function save(){try{localStorage.setItem(KEY,JSON.stringify(db));return true}catch(e){db=readData();toast('存储空间不足，请先备份后减少图片');return false}}
function toast(s){const el=$('#toast');el.textContent=s;el.classList.remove('hidden');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.add('hidden'),2600)}
function backHome(){changePage('home')}
function changePage(p,t){
  if(page===p&&(!t||tab===t))return;
  if(page==='expense' && typeof Expense!=='undefined')Expense.unmount();
  if(p==='logs'){logDay='';editLogId=null;photoDraft=[];draftDay=localDate()}
  page=p;
  tab=t||(modules[p]?.tabs?.[0]||'');
  render();
}
function changeTab(t){
  if(tab===t)return;
  if(page==='logs'){logDay='';if(t==='新增'){editLogId=null;photoDraft=[];draftDay=localDate()}}
  tab=t;
  renderNav();
  renderView();
}
function navigateMonth(delta){if(!delta)return;const [y,m]=month.split('-').map(Number);const d=new Date(y,m-1+delta,1);month=`${d.getFullYear()}-${pad(d.getMonth()+1)}`;selectedDate=month+'-01';renderView()}
const row=(a,b)=>`<div class="detail"><span>${a}</span><b>${b}</b></div>`;
function applyPreferences(){
  const {title,theme,motion}=db.preferences;
  const root=document.documentElement;
  root.dataset.theme=theme;
  root.classList.toggle('motion-off',!motion);
  document.title=title;
  document.querySelector('meta[name="theme-color"]').content=theme==='dark'?'#151e2c':'#ffffff';
}
function render(){
  applyPreferences();
  const m=modules[page];
  const homePage=page==='home';
  $('#header').innerHTML=homePage?`
    <div class="home-heading">
      <img class="brandicon" src="icon-192.png" alt="">
      <h1 class="title">${esc(db.preferences.title)}</h1>
      <time class="home-date" datetime="${today}">
        <span>${homeDate}</span><small>${homeWeekday}</small>
      </time>
    </div>`:`
    <div class="module-bar">
      <button class="module-back" type="button" onclick="backHome()" aria-label="返回工作台">工作台</button>
      <h1 class="module-title">${m?.name||'设置'}</h1>
    </div>`;
  renderNav();
  renderView();
}
function renderNav(){
  const nav=$('#nav');
  const tabs=modules[page]?.tabs||[];
  nav.hidden=page!=='expense' && !tabs.length;
  $('#app').classList.toggle('without-nav',nav.hidden);
  nav.innerHTML=tabs.map(t=>`<button ${tab===t?'class="active" aria-current="page"':''}
    onclick="changeTab('${t}')">${t}</button>`).join('');
}
let renderedRoute='';
function renderView(){
  const view=$('#view');
  const route=page+'|'+tab;
  const entering=route!==renderedRoute;
  renderedRoute=route;
  if(page==='expense'){
    view.innerHTML='<div id="expense-main" class="expense-module"></div>';
    if(entering)view.scrollTop=0;
    const content=$('#expense-main');
    if(typeof Expense==='undefined'){
      content.innerHTML='<div class="panel">费用管理加载失败，请刷新页面重试。 <button class="button alt" onclick="location.reload()">刷新</button></div>';
      return;
    }
    Expense.mount(content,$('#nav'),$('#expense-overlays'),{toast,confirmAction});
    return;
  }
  const pages={home,settings:globalSettings,attendance:attendancePage,salary:salaryPage,logs:logsPage,parts:partsPage};
  view.innerHTML=`<div class="page${entering?' enter':''}">${pages[page]()}</div>`;
  if(entering)view.scrollTop=0;
  if(page==='logs'&&tab==='新增')bindLogPhotos();
  if(page==='logs'&&tab==='查询'&&!logDay)filterLogs();
  if(page==='attendance'&&tab==='登记')adjustAttFields();
}
function home(){
  const entry=db.attendance[today];
  const logsToday=db.logs.filter(x=>x.date===today).length;
  let expenseCount=0;
  try{expenseCount=JSON.parse(localStorage.getItem(expenseKey)||'{}').recs?.length||0}catch(e){}
  const summaries={
    expense:expenseCount?expenseCount+' 条费用记录':'记账、报销与票据',
    attendance:entry?'今日 · '+statusName(entry.status):'今日尚未登记',
    salary:db.salary.base>0?'本月试算 · '+fmt(calcMonth(currentMonth).total):'月薪试算与历史结算',
    parts:db.parts.length?db.parts.filter(p=>partStage(p)==='库存').length+' 件待售 · '+db.parts.filter(p=>p.order&&!p.sale).length+' 单处理中':'配件库存、销售与分成',
    logs:logsToday?'今日 '+logsToday+' 条日志':'今日暂无日志'
  };
  const tile=(key,name,icon,summary)=>{
    const content=`<span class="tile-content">
      <span class="symbol" aria-hidden="true"><i class="module-icon ${icon}"></i></span>
      <span class="tile-copy"><strong>${name}</strong><small>${esc(summary)}</small></span>
    </span>`;
    return `<button class="tile" data-module="${key}" onclick="changePage('${key}')">${content}</button>`;
  };
  return `<section class="module-list" aria-labelledby="workspace-title">
    <h2 id="workspace-title">工作台</h2>
    <div class="module-group" role="group" aria-label="工作模块">
      ${Object.entries(modules).map(([key,m])=>tile(key,m.name,m.icon,summaries[key])).join('')}
    </div>
    <div class="module-group settings-group">${tile('settings','设置','preferences','备份、恢复与更新')}</div>
  </section>`;
}
function statusName(s){return {work:'正常出勤',rest:'休息',leave:'请假',travel:'出差/外勤',other:'其他'}[s]||'未登记'}
function normDays(entry){if(!entry)return 0;return entry.status==='rest'||entry.status==='leave'?Number(entry.units||1):0}
function calcMonth(m){const entries=Object.entries(db.attendance).filter(([d])=>d.startsWith(m));let leave=0,full=0,half=0,work=0;for(const [,e] of entries){leave+=normDays(e);full+=Number(e.night==='full');half+=Number(e.night==='half');work+=Number(e.status==='work'||e.status==='travel')}
const s=db.salary,base=Math.max(0,+s.base||0),divisor=Math.max(1,+s.divisor||DEFAULT_SALARY_DIVISOR),day=base/divisor,rest=Math.max(0,+s.paidRestDays||0),night=day*(full*(+s.nightFullFactor||0)+half*(+s.nightHalfFactor||0)),unused=Math.max(0,rest-leave),extraRest=unused*day*(+s.unusedRestFactor||0),over=Math.max(0,leave-rest),deduct=over*day,allowance=(+s.allowance||0)+(+s.otherAllowance||0),total=base+allowance+night+extraRest-deduct;const [yy,mm]=m.split('-').map(Number),totalDays=new Date(yy,mm,0).getDate();return {entries:entries.length,leave,full,half,work,day,base,night,unused,extraRest,over,deduct,allowance,total,totalDays,missing:totalDays-entries.length}}
function monthBar(){return `<div class="row" style="margin-bottom:12px"><button class="iconbtn" onclick="navigateMonth(-1)">‹</button><b>${esc(month)} 月</b><button class="iconbtn" onclick="navigateMonth(1)">›</button></div>`}
function attendancePage(){if(tab==='日历')return attendanceCalendar();if(tab==='登记')return attendanceForm();if(tab==='统计')return attendanceStats();return attendanceSettings()}
function attendanceCalendar(){const [y,m]=month.split('-').map(Number);const offset=(new Date(y,m-1,1).getDay()+6)%7;const days=new Date(y,m,0).getDate();let cells='';for(let i=0;i<offset;i++)cells+='<div class="day empty"></div>';for(let n=1;n<=days;n++){const d=month+'-'+pad(n),e=db.attendance[d];cells+=`<button class="day ${e?.status||''} ${selectedDate===d?'sel':''}" onclick="selectDay('${d}')">${n}<span class="dot"></span></button>`}const chosen=db.attendance[selectedDate];return `${monthBar()}<div class="panel"><div class="calendar">${['一','二','三','四','五','六','日'].map(x=>`<div class="dow">${x}</div>`).join('')}${cells}</div><p class="tagline">🟢 出勤　🟠 休息　🔴 请假　🟣 外勤</p></div><div class="panel"><h3>${esc(selectedDate)} · ${chosen?statusName(chosen.status):'未登记'}</h3>${chosen?row('晚间加班',chosen.night==='full'?nightLabel('full'):chosen.night==='half'?nightLabel('half'):'无')+row('备注',esc(chosen.note||'无')):'<p class="muted">选择日期即可补录或修改</p>'}<button class="button full" onclick="changeTab('登记')">${chosen?'编辑当天考勤':'登记当天考勤'}</button></div>`}
function selectDay(d){if(selectedDate===d)return;selectedDate=d;renderView()}
function attendanceForm(){const e=db.attendance[selectedDate]||{},st=e.status||'work';return `<div class="panel"><h3>考勤登记</h3><form id="attForm" onsubmit="saveAttendance(event)"><div class="field"><label for="attDate">日期</label><span class="picker-control"><input type="date" id="attDate" onchange="selectAttendanceDate(this.value)" value="${esc(selectedDate)}" required></span></div><div class="field"><label for="attStatus">出勤状态</label><select class="input" id="attStatus" onchange="adjustAttFields()">${[['work','正常出勤'],['rest','休息'],['leave','请假'],['travel','出差/外勤'],['other','其他']].map(([v,n])=>`<option value="${v}" ${st===v?'selected':''}>${n}</option>`).join('')}</select></div><div id="unitsBox" class="field"><label for="attUnits">休息/请假天数</label><select id="attUnits" class="input"><option value="1" ${Number(e.units||1)===1?'selected':''}>一天（1）</option><option value="0.5" ${Number(e.units)===.5?'selected':''}>半天（0.5）</option></select></div><div class="field"><label for="attNight">晚间加班（只对出勤/外勤有效）</label><select id="attNight" class="input"><option value="none">没有加班</option><option value="half" ${e.night==='half'?'selected':''}>${nightLabel('half')}</option><option value="full" ${e.night==='full'?'selected':''}>${nightLabel('full')}</option></select></div><div class="field"><label for="attNote">备注（可选）</label><textarea class="input" id="attNote" maxlength="500" placeholder="例如：客户现场维修、请假原因">${esc(e.note||'')}</textarea></div><button class="button full" type="submit">保存考勤</button>${e.status?'<button type="button" class="button danger full" style="margin-top:8px" onclick="deleteAttendance()">删除当天记录</button>':''}</form></div>`}
function selectAttendanceDate(date){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||selectedDate===date)return;
  selectedDate=date;
  month=date.slice(0,7);
  renderView();
}
function adjustAttFields(){const st=$('#attStatus')?.value;if(!st)return;$('#unitsBox').classList.toggle('hidden',!['leave','rest'].includes(st));$('#attNight').disabled=!['work','travel'].includes(st)}
function saveAttendance(ev){ev.preventDefault();const d=$('#attDate').value;if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return toast('日期格式错误');const status=$('#attStatus').value,night=['work','travel'].includes(status)?$('#attNight').value:'none';db.attendance[d]={status,units:['rest','leave'].includes(status)?Number($('#attUnits').value):0,night,note:$('#attNote').value.trim()};if(!save())return;selectedDate=d;month=d.slice(0,7);tab='日历';render();toast('考勤已保存')}
async function deleteAttendance(){if(!await confirmAction('确认删除当天考勤记录？'))return;delete db.attendance[selectedDate];if(!save())return;tab='日历';render()}
function attendanceStats(){const v=calcMonth(month);return `${monthBar()}<div class="metrics">${metric('已登记日期',v.entries+' 天')}${metric('正常出勤/外勤',v.work+' 天')}${metric('休息及请假',v.leave+' 天')}${metric('晚班一班',v.full+' 次')}${metric('晚班半班',v.half+' 次')}${metric('剩余休息额度',v.unused+' 天')}</div><div class="panel" style="margin-top:12px">${row('超出休息额度',v.over+' 天')}${row('尚未登记',v.missing+' 天')}</div><button class="button alt full" style="margin-top:12px" onclick="copyAttendance()">复制当月考勤</button>`}
function monthlyAttendanceReport(m){
  const v=calcMonth(m);
  const lines=[m+' 考勤统计',
    '已登记：'+v.entries+' 天',
    '正常出勤/外勤：'+v.work+' 天',
    '休息及请假：'+v.leave+' 天',
    '晚班一班：'+v.full+' 次',
    '晚班半班：'+v.half+' 次',
    '剩余休息额度：'+v.unused+' 天',
    '超出休息额度：'+v.over+' 天',
    '尚未登记：'+v.missing+' 天（未登记不代表缺勤）',
    '', '逐日考勤明细：'];
  for(let day=1;day<=v.totalDays;day++){
    const date=m+'-'+pad(day), e=db.attendance[date];
    if(!e){lines.push(date+'：未登记');continue}
    const details=[statusName(e.status)];
    if(['rest','leave'].includes(e.status))details.push(normDays(e)+' 天');
    if(['work','travel'].includes(e.status)&&['full','half'].includes(e.night))details.push('晚间'+nightLabel(e.night));
    if(e.note?.trim())details.push('备注：'+e.note.trim().replace(/\s*\n\s*/g,'；'));
    lines.push(date+'：'+details.join(' · '));
  }
  return lines.join('\n');
}
async function copyAttendance(){
  const report=monthlyAttendanceReport(month);
  try{
    await navigator.clipboard.writeText(report);
    toast('已复制当月考勤，可直接粘贴');
  }catch{
    if(openModal(`<h3>请长按文字复制考勤</h3>
      <textarea class="input" id="attendanceReportText" aria-label="月度考勤" rows="12" readonly>${esc(report)}</textarea>
      <button class="button full" onclick="closeModal()">关闭</button>`)){
      $('#attendanceReportText').select();
    }
  }
}
function nightLabel(id){
  const {start,end}=db.schedule[id];
  const label=id==='full'?'一班':'半班';
  return `${label}（${start}–${end<start?'次日 ':''}${end}）`;
}
function attendanceSettings(){
  return `<form onsubmit="saveAttendanceSettings(event)">
    <section class="panel">
      <h3>上班时间</h3>
      ${shifts.map(({id,label})=>`<fieldset class="shift">
        <legend>${label}</legend>
        <div class="field-pair">
          <div class="field">
            <label for="${id}Start">开始</label>
            <span class="picker-control"><input type="time" id="${id}Start" name="${id}Start" aria-label="${label}开始" value="${db.schedule[id].start}" required></span>
          </div>
          <div class="field">
            <label for="${id}End">结束</label>
            <span class="picker-control"><input type="time" id="${id}End" name="${id}End" aria-label="${label}结束" value="${db.schedule[id].end}" required></span>
          </div>
        </div>
      </fieldset>`).join('')}
    </section>
    <section class="panel">
      <div class="field">
        <label for="attendanceRest">每月带薪休息额度（天）</label>
        <input class="input" type="number" id="attendanceRest" name="paidRestDays" min="0" max="31" step="any" value="${esc(db.salary.paidRestDays)}" required>
      </div>
      <button class="button full" type="submit">保存考勤设置</button>
    </section>
  </form>`;
}
function saveAttendanceSettings(event){
  event.preventDefault();
  const fields=new FormData(event.currentTarget);
  const schedule={};
  for(const {id,label} of shifts){
    const start=fields.get(id+'Start');
    const end=fields.get(id+'End');
    if(!validTime(start)||!validTime(end)||start===end)return toast(label+'的开始和结束时间需要不同');
    schedule[id]={start,end};
  }
  const paidRestDays=Number(fields.get('paidRestDays'));
  if(!Number.isFinite(paidRestDays)||paidRestDays<0||paidRestDays>31)return toast('请输入 0 至 31 天的休息额度');
  db.schedule=schedule;
  db.salary.paidRestDays=paidRestDays;
  if(save())toast('考勤设置已保存');
  renderView();
}
function metric(n,v){return `<div class="metric"><small>${n}</small><b class="sm">${v}</b></div>`}
function salaryPage(){if(tab==='设置')return salarySettings();if(tab==='历史')return salaryHistory();if(tab==='明细')return salaryDetails();return salaryOverview()}
function salaryOverview(){const v=calcMonth(month);return `${monthBar()}<div class="hero"><small>${month} · 预计应得工资</small><h2>${fmt(v.total)}</h2><small>依据已登记考勤试算，未结算</small></div><div class="metrics">${metric('日工资基数',fmt(v.day))}${metric('晚间加班费',fmt(v.night))}${metric('休息额度加班费',fmt(v.extraRest))}${metric('超额休假扣款',fmt(v.deduct))}</div><div class="panel" style="margin-top:12px">${row('固定工资',fmt(v.base))}${row('全部补贴',fmt(v.allowance))}${row('剩余休息额度',v.unused+'天')}${row('未登记日期',v.missing+'天')}</div>`}
function salaryDetails(){const v=calcMonth(month);return `${monthBar()}<div class="panel"><h3>本月核算明细</h3>${row('月固定工资',fmt(v.base))}${row('固定补贴 + 临时补贴',fmt(v.allowance))}${row(`晚间一班 ${v.full} 次 × ${fmt(v.day)} × ${db.salary.nightFullFactor}`,fmt(v.full*v.day*db.salary.nightFullFactor))}${row(`晚间半班 ${v.half} 次 × ${fmt(v.day)} × ${db.salary.nightHalfFactor}`,fmt(v.half*v.day*db.salary.nightHalfFactor))}${row(`未休息 ${v.unused} 天 × 日薪`,fmt(v.extraRest))}${row(`超额请假 ${v.over} 天`, '−'+fmt(v.deduct))}<div class="detail"><b>预计应得工资</b><b style="color:var(--accent)">${fmt(v.total)}</b></div></div><div class="panel"><button class="button full" onclick="settleSalary()">保存本月结算快照</button></div>`}
const salaryFields=[
  ['base','每月固定工资（元）'],['divisor','日工资折算天数',1],
  ['allowance','固定月补贴（元）'],['otherAllowance','临时补贴（元）'],
  ['nightFullFactor','晚间一班日薪倍数'],['nightHalfFactor','晚间半班日薪倍数'],
  ['paidRestDays','每月带薪休息额度（天）',0,31],['unusedRestFactor','未用休息额度日薪倍数']
];
function salarySettings(){
  return `<section class="panel"><h3>工资计算设置</h3>
    <form onsubmit="saveSalary(event)">
      <div class="field-pair salary-fields">
      ${salaryFields.map(([key,label,min=0,max])=>`<div class="field">
        <label for="salary-${key}">${label}</label>
        <input class="input" id="salary-${key}" name="${key}" type="number" inputmode="decimal"
          min="${min}" ${max===undefined?'':`max="${max}"`} step="any" value="${esc(db.salary[key])}" required>
      </div>`).join('')}
      </div>
      <button class="button full" type="submit">保存工资规则</button>
    </form>
  </section>`;
}
function saveSalary(event){
  event.preventDefault();
  const fields=new FormData(event.currentTarget);
  const next={};
  for(const [key,,min=0,max=Infinity] of salaryFields){
    const value=Number(fields.get(key));
    if(!Number.isFinite(value)||value<min||value>max)return toast('请检查工资设置');
    next[key]=value;
  }
  db.salary={...db.salary,...next};
  if(save())toast('工资规则已保存');
  renderView();
}
async function settleSalary(){const v=calcMonth(month);if(v.missing>0&&!await confirmAction(`本月还有 ${v.missing} 天未登记。继续保存的工资快照可能不准确。是否仍要继续？`))return;if(!await confirmAction(`确认保存 ${month} 工资结算快照 ${fmt(v.total)}？可以重新结算覆盖同月快照。`))return;db.settlements[month]={...v,month,createdAt:new Date().toISOString(),salarySettings:{...db.salary}};if(save())toast('结算快照已保存')}
function salaryHistory(){const all=Object.entries(db.settlements).sort((a,b)=>b[0].localeCompare(a[0]));return `<div class="panel"><h3>历史结算</h3>${all.length?all.map(([k,v])=>`<button class="item" onclick="showSettlement('${esc(k)}')"><div class="row"><b>${esc(k)}</b><b>${fmt(v.total)}</b></div><small>保存时间 ${esc(v.createdAt?.slice(0,10)||'')}</small></button>`).join(''):'<p class="muted">暂无已结算月份。在「工资 → 明细」中保存结算快照。</p>'}</div>`}
function showSettlement(m){const v=db.settlements[m];if(!v)return;openModal(`<h3>${esc(m)} · 已保存结算</h3>${row('固定工资',fmt(v.base))}${row('补贴',fmt(v.allowance))}${row('晚间加班',fmt(v.night))}${row('休息额度加班',fmt(v.extraRest))}${row('超额请假扣款',fmt(v.deduct))}${row('结算金额',fmt(v.total))}<button class="button alt full" onclick="closeModal()">关闭</button>`)}
let logDay='',draftDay=localDate(),searchMonth='';
function logsPage(){
  if(tab==='新增')return logsForm();
  if(tab==='设置')return logsSettings();
  if(logDay)return logDayPage();
  if(tab==='查询')return logsSearch();
  return logsList();
}
function logDateLabel(date){
  const [year,month,day]=date.split('-');
  return `${year}年${Number(month)}月${Number(day)}日`;
}
function dayButtons(items){
  const days=new Map();
  for(const entry of items)days.set(entry.date,(days.get(entry.date)||0)+1);
  return [...days.keys()].sort().reverse().map(date=>`<button class="item day-row" data-date="${esc(date)}" onclick="openLogDay(this.dataset.date)">
    <b>${esc(logDateLabel(date))}</b><small>${days.get(date)} 条记录</small></button>`).join('');
}
function openLogDay(date){logDay=date;renderView();$('#view').scrollTop=0}
function dailyReport(date){
  const entries=db.logs.filter(entry=>entry.date===date).reverse();
  if(!entries.length)return '';
  const blocks=entries.map((entry,index)=>{
    const lines=[(index+1)+'．'+entry.place+'（'+entry.status+'）'];
    if(entry.taskTitle&&entry.taskTitle!==entry.content)lines.push('跟进任务：'+entry.taskTitle);
    lines.push(entry.content.trim());
    if(entry.issue?.trim())lines.push('问题与后续：'+entry.issue.trim());
    return lines.join('\n');
  });
  return ['工作汇报｜'+logDateLabel(date),...blocks].join('\n\n');
}
async function copyReport(date){
  const report=dailyReport(date);
  if(!report)return toast('当天还没有已保存的工作日志');
  try{
    await navigator.clipboard.writeText(report);
    toast('已复制工作汇报，可直接粘贴');
  }catch{
    if(openModal(`<h3>请长按文字复制汇报</h3>
      <textarea class="input" id="reportText" aria-label="工作汇报" rows="10" readonly>${esc(report)}</textarea>
      <button class="button full" onclick="closeModal()">关闭</button>`)){
      $('#reportText').select();
    }
  }
}
function logsList(){
  return `<div class="row"><h3 class="sectionhead">工作日期</h3><button class="button" onclick="newLog()">＋ 新增</button></div>
    <button class="button alt full" style="margin-bottom:12px" onclick="copyReport(localDate())">复制今日汇报</button>
    ${dayButtons(db.logs)||'<div class="panel center">还没有工作日志</div>'}`;
}
function logDayPage(){
  const entries=db.logs.filter(x=>x.date===logDay);
  return `<button class="text-action" onclick="openLogDay('')">${tab==='查询'?'返回查询':'返回日期列表'}</button>
    <div class="row"><h3>${esc(logDateLabel(logDay))}</h3><button class="button alt" onclick="newLog(logDay)">新增记录</button></div>
    <button class="button alt full" style="margin-bottom:12px" onclick="copyReport(logDay)">复制当天汇报</button>
    ${entries.map(logCard).join('')||'<div class="panel center">当天暂无记录</div>'}`;
}
const taskKey=entry=>String(entry.taskId??entry.id);
const taskTitle=entry=>entry.taskTitle||entry.content.split('\n')[0].slice(0,70);
function continuingTasks(date){
  const latest=new Map();
  for(const entry of db.logs){
    const key=taskKey(entry),previous=latest.get(key);
    if(!previous||entry.date>previous.date||(entry.date===previous.date&&String(entry.id)>String(previous.id)))latest.set(key,entry);
  }
  return [...latest.values()].filter(x=>x.date<date&&x.status!=='已完成').sort((a,b)=>b.date.localeCompare(a.date));
}
function continuationOptions(date){
  return '<option value="">新任务</option>'+continuingTasks(date).map(x=>`<option value="${esc(taskKey(x))}">${esc(taskTitle(x))} · ${esc(x.place)} · ${esc(x.date)}</option>`).join('');
}
// Keep unsaved edits local to this open form when switching tasks.
const continuationDrafts=new WeakMap();
function selectContinuation(form){
  const fields=form.elements;
  const key=fields.task.value;
  const state=continuationDrafts.get(form) || {current:'',drafts:new Map()};
  if(key===state.current)return;
  state.drafts.set(state.current,{
    place:fields.place.value,content:fields.content.value,status:fields.status.value,
    issue:fields.issue.value,photos:photoDraft
  });
  const task=continuingTasks(fields.date.value).find(entry=>taskKey(entry)===key);
  const draft=state.drafts.get(key);
  const source=draft || task;
  if(!source)return;
  fields.place.value=source.place;
  fields.content.value=draft ? draft.content : (task.issue?.trim() || task.content);
  fields.status.value=source.status;
  fields.issue.value=draft?.issue || '';
  photoDraft=draft?.photos || [];
  renderPhotoPreview();
  state.current=key;
  continuationDrafts.set(form,state);
}
function changeLogDate(form){
  const {task,date}=form.elements;
  if(!task)return;
  const key=task.value;
  task.innerHTML=continuationOptions(date.value);
  if([...task.options].some(option=>option.value===key))task.value=key;
  else selectContinuation(form);
}
function logCard(l){return `<button class="item" data-id="${esc(l.id)}" onclick="editLog(this.dataset.id)"><div class="between"><small>${l.taskTitle?esc(l.taskTitle):'工作记录'}</small><span class="status">${esc(l.status)}</span></div><b style="margin:8px 0">📍 ${esc(l.place)}</b><div style="font-size:13px;white-space:pre-wrap;line-height:1.5">${esc(l.content)}</div>${l.issue?`<small>后续事项 · ${esc(l.issue)}</small>`:''}${l.photos?.length?`<small>📷 ${l.photos.length} 张图片</small>`:''}</button>`}
function newLog(date=localDate()){draftDay=date;editLogId=null;photoDraft=[];tab='新增';render()}
function editLog(id){editLogId=id;photoDraft=[...(db.logs.find(x=>String(x.id)===String(id))?.photos||[])];tab='新增';render()}
function logsForm(){const l=db.logs.find(x=>String(x.id)===String(editLogId))||{date:draftDay,place:'',content:'',issue:'',status:'进行中'};return `<div class="panel"><h3>${editLogId?'编辑工作日志':'新增工作日志'}</h3><form id="logForm" onsubmit="saveLog(event)"><div class="field"><label for="workDate">工作日期</label><span class="picker-control"><input type="date" id="workDate" name="date" onchange="changeLogDate(this.form)" value="${esc(l.date)}" required></span></div>${editLogId?(l.taskTitle?`<p class="muted">关联任务 · ${esc(l.taskTitle)}</p>`:''):`<div class="field"><label for="taskChoice">继续未完成的任务</label><select id="taskChoice" name="task" class="input" onchange="selectContinuation(this.form)">${continuationOptions(l.date)}</select></div>`}<div class="field"><label>工作地点（可选历史地点）</label><input class="input" name="place" list="places" value="${esc(l.place)}" maxlength="100" placeholder="例如：客户工厂 / 公司" required><datalist id="places">${db.places.map(p=>`<option value="${esc(p)}">`).join('')}</datalist></div><div class="field"><label>工作内容</label><textarea class="input" name="content" required maxlength="6000" placeholder="今天做了什么？">${esc(l.content)}</textarea></div><div class="field"><label>遇到的问题、后续事项（可选）</label><textarea class="input" name="issue" maxlength="3000" placeholder="待解决的问题、下一步计划">${esc(l.issue||'')}</textarea></div><div class="field"><label>工作状态</label><select class="input" name="status">${['进行中','已完成','待处理'].map(s=>`<option ${l.status===s?'selected':''}>${s}</option>`).join('')}</select></div><div class="field"><label>现场照片（最多3张；为保护本机存储，将压缩后保存）</label><input id="logPhotos" type="file" accept="image/*" multiple class="input"><div id="photoPreview" class="photos"></div></div><button class="button full" type="submit">保存工作日志</button>${editLogId?'<button class="button danger full" type="button" style="margin-top:8px" onclick="deleteLog()">删除此日志</button>':''}</form></div>`}
function bindLogPhotos(){setTimeout(()=>{const el=$('#logPhotos');if(!el)return;el.onchange=async ev=>{const photos=photoDraft;const files=[...ev.target.files];if(photos.length+files.length>3)return toast('每条日志最多3张图片');try{for(const f of files){if(!f.type.startsWith('image/'))throw Error('只能选择图片');photos.push(await compressImage(f))}renderPhotoPreview()}catch(e){toast(e.message||'图片读取失败')}ev.target.value=''};renderPhotoPreview()},0)}
function renderPhotoPreview(){const p=$('#photoPreview');if(p)p.innerHTML=photoDraft.map((s,i)=>`<div style="position:relative"><img alt="附件${i+1}" src="${s}"><button type="button" class="iconbtn" onclick="removePhoto(${i})" style="position:absolute;right:0;top:0;padding:3px">×</button></div>`).join('')}
function removePhoto(i){photoDraft.splice(i,1);renderPhotoPreview()}
function compressImage(file){return new Promise((resolve,reject)=>{const reader=new FileReader;reader.onerror=()=>reject(Error('图片读取失败'));reader.onload=()=>{const im=new Image;im.onload=()=>{const scale=Math.min(1,920/Math.max(im.width,im.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.width*scale));c.height=Math.max(1,Math.round(im.height*scale));const ctx=c.getContext('2d');ctx.drawImage(im,0,0,c.width,c.height);resolve(c.toDataURL('image/jpeg',.64))};im.onerror=()=>reject(Error('图片无效'));im.src=reader.result};reader.readAsDataURL(file)})}
function saveLog(ev){ev.preventDefault();const f=new FormData(ev.target),place=String(f.get('place')||'').trim(),content=String(f.get('content')||'').trim(),date=String(f.get('date')||'');if(!place||!content||!date)return toast('请填写日期、地点和工作内容');const old=db.logs.find(x=>String(x.id)===String(editLogId));const key=f.get('task');
const prior=key?continuingTasks(date).find(x=>taskKey(x)===key):null;
if(key&&!prior)return toast('该任务已完成或所选日期不适用');
if(old&&db.logs.some(x=>x!==old&&taskKey(x)===taskKey(old)&&x.date===date))return toast('当天已有该任务的记录');
const id=old?.id??crypto.randomUUID();
const log={id,taskId:old?taskKey(old):prior?taskKey(prior):id,taskTitle:old?.taskTitle||(prior?taskTitle(prior):''),date,place,content,issue:String(f.get('issue')||'').trim(),status:f.get('status'),photos:[...photoDraft],createdAt:old?.createdAt||new Date().toISOString()};db.logs=old?db.logs.map(x=>x.id===old.id?log:x):[log,...db.logs];if(!db.places.includes(place))db.places.push(place);if(!save())return;editLogId=null;photoDraft=[];logDay=date;tab='日志';render();toast('工作日志已保存')}
async function deleteLog(){if(!await confirmAction('确定删除这条工作日志及附带照片吗？'))return;db.logs=db.logs.filter(x=>String(x.id)!==String(editLogId));if(!save())return;editLogId=null;photoDraft=[];tab='日志';render()}
function logsSearch(){return `<div class="panel"><h3>搜索工作日志</h3><div class="field"><label>关键词（地点、工作内容或待处理事项）</label><input id="logQuery" class="input" value="${esc(logSearch)}" placeholder="例如：客户、伺服、电机" oninput="filterLogs()"></div><div class="field"><label for="logMonth">指定月份（可选）</label><span class="picker-control"><input id="logMonth" type="month" value="${esc(searchMonth)}" onchange="filterLogs()"></span></div></div><div id="logResults"></div><script type="application/json" id="countData">${db.logs.length}</script>`}
function filterLogs(){logSearch=$('#logQuery').value.trim();const m=searchMonth=$('#logMonth').value;const q=logSearch.toLowerCase(),items=db.logs.filter(x=>(!m||x.date.startsWith(m))&&[x.place,x.content,x.issue,x.status,x.taskTitle].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date));$('#logResults').innerHTML=items.length?dayButtons(items):'<div class="panel muted center">没有符合条件的工作日志</div>'}
function logsSettings(){return `<div class="panel"><h3>常用地点</h3><p class="tagline">新增日志时，使用过的工作地点会自动出现在输入提示中。</p>${db.places.length?db.places.map(x=>`<div class="detail"><span>${esc(x)}</span></div>`).join(''):'<p class="muted">尚无工作地点</p>'}</div><p class="hint">照片压缩后仍保存在本机；备份时会包含照片，建议定期导出备份。清除网站数据会删除这些记录。</p>`}
function globalSettings(){
  const {title,theme,motion}=db.preferences;
  return `<section class="panel">
    <h3>应用偏好</h3>
    <form onsubmit="savePreferences(event)">
      <div class="field">
        <label for="appTitle">首页名称</label>
        <input class="input" id="appTitle" name="title" maxlength="16" value="${esc(title)}" required>
      </div>
      <div class="field">
        <label for="appTheme">界面主题</label>
        <select class="input" id="appTheme" name="theme">
          <option value="light" ${theme==='light'?'selected':''}>浅色</option>
          <option value="dark" ${theme==='dark'?'selected':''}>深色</option>
        </select>
      </div>
      <label class="preference-toggle"><input type="checkbox" name="motion" ${motion?'checked':''}> 页面动画</label>
      <button class="button full" type="submit">保存应用偏好</button>
    </form>
  </section>
  <section class="panel">
    <h3>数据管理</h3>
    <p class="tagline">记录保存在这台设备，可以备份后恢复到其他设备。</p>
    <button class="button full" onclick="exportBackup()">备份全部数据（JSON）</button>
    <button class="button alt full" style="margin-top:9px" onclick="$('#restoreFile').click()">从备份恢复</button>
  </section>
  <section class="panel">
    <h3>软件更新</h3>${row('当前版本',APP_VERSION)}
    <button class="button alt full" onclick="checkVersion(this)">检查更新</button>
    <p class="tagline" id="updateText" role="status"></p>
  </section>`;
}
function savePreferences(event){
  event.preventDefault();
  const fields=new FormData(event.currentTarget);
  const title=String(fields.get('title')||'').trim();
  if(!title||title.length>16)return toast('请输入 1 至 16 个字符的名称');
  db.preferences={title,theme:fields.get('theme')==='dark'?'dark':'light',motion:fields.has('motion')};
  if(save())toast('应用偏好已保存');
  render();
}
function exportBackup(){const payload={format:'jianlu-backup',schema:1,exportedAt:new Date().toISOString(),appVersion:APP_VERSION,jianlu:db,expenseRaw:localStorage.getItem(expenseKey)};const blob=new Blob([JSON.stringify(payload)],{type:'application/json;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`简录备份-${today}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);toast('备份已生成，请保存好文件')}
$('#restoreFile').addEventListener('change',async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;if(file.size>35*1024*1024)return toast('备份超过35MB，请联系支持');try{const parsed=JSON.parse(await file.text());if(parsed.format!=='jianlu-backup'||parsed.schema!==1||!parsed.jianlu||!Array.isArray(parsed.jianlu.logs)||typeof parsed.jianlu.attendance!=='object')throw Error('不是受支持的简录备份');if(parsed.expenseRaw!==null){const ex=JSON.parse(parsed.expenseRaw);if(!ex||!Array.isArray(ex.recs))throw Error('费用备份格式错误')}if(!await confirmAction('恢复备份会覆盖这台设备当前的费用、考勤、工资、工作日志和拆机配件！建议先导出现有备份。确定恢复吗？'))return;
const oldJ=localStorage.getItem(KEY),oldB=localStorage.getItem(expenseKey);try{localStorage.setItem(KEY,JSON.stringify(parsed.jianlu));if(parsed.expenseRaw!==null)localStorage.setItem(expenseKey,parsed.expenseRaw)}catch(err){if(oldJ===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,oldJ);if(oldB===null)localStorage.removeItem(expenseKey);else localStorage.setItem(expenseKey,oldB);throw Error('本机空间不足，恢复已尝试回滚')}db=readData();render();toast('备份恢复成功')}catch(err){toast('恢复失败：'+err.message)}});
const dialog=$('#modalback');
function openModal(html){
  if(dialog.open)return false;
  dialog.returnValue='';
  $('#modal').innerHTML=html;
  dialog.showModal();
  return true;
}
function closeModal(value='cancel'){if(dialog.open)dialog.close(value)}
function confirmAction(message){
  return new Promise(resolve=>{
    if(!openModal(`<h3>请确认</h3><p>${esc(message)}</p>
      <form method="dialog" class="dialog-actions">
        <button class="button alt" value="cancel" autofocus>取消</button>
        <button class="button" value="confirm">确认</button>
      </form>`)){resolve(false);return}
    dialog.addEventListener('close',()=>resolve(dialog.returnValue==='confirm'),{once:true});
  });
}
dialog.addEventListener('click',event=>{if(event.target===dialog)closeModal()});
dialog.addEventListener('cancel',event=>{event.preventDefault();closeModal()});
function numericVersion(v){return String(v).split(/[.-]/).slice(0,3).map(x=>parseInt(x,10)||0)}
function isNewer(a,b){const x=numericVersion(a),y=numericVersion(b);for(let i=0;i<3;i++)if((x[i]||0)!==(y[i]||0))return(x[i]||0)>(y[i]||0);return false}
async function checkVersion(button){
  if(button.disabled)return;
  const label=$('#updateText');
  button.disabled=true;
  label.textContent='正在检查…';
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),12000);
  try{
    const response=await fetch('version.json?ts='+Date.now(),{cache:'no-store',signal:controller.signal});
    if(!response.ok)throw Error('network');
    const version=(await response.json()).version;
    if(typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version))throw Error('format');
    if(!isNewer(version,APP_VERSION)){
      label.textContent='当前已是最新版本';
      return;
    }
    label.textContent='发现新版本 '+version;
    if(label.isConnected){
      openModal(`<h3>发现新版本</h3>${row('当前版本',APP_VERSION)}${row('可更新版本',version)}
        <div class="dialog-actions"><button class="button alt" onclick="closeModal()">稍后</button>
        <button class="button" onclick="updateNow('${version}',this)">立即更新</button></div>`);
    }
  }catch{
    label.textContent='检查失败，请确认网络连接后重试';
  }finally{
    clearTimeout(timer);
    button.disabled=false;
  }
}

function requestRelease(worker,version){
  return new Promise((resolve,reject)=>{
    const channel=new MessageChannel();
    const timer=setTimeout(()=>finish(false),65000);
    function finish(ok){
      clearTimeout(timer);
      channel.port1.close();
      if(ok)resolve();
      else reject(Error('Update failed'));
    }
    channel.port1.onmessage=event=>finish(event.data?.ok);
    worker.postMessage({type:'install-release',version},[channel.port2]);
  });
}

async function updateNow(version,button){
  if(button.disabled)return;
  button.disabled=true;
  button.textContent='正在更新…';
  button.previousElementSibling.disabled=true;
  try{
    const worker=navigator.serviceWorker?.controller;
    if(worker)await requestRelease(worker,version);
    location.replace('./?update='+Date.now());
  }catch{
    closeModal();
    toast('更新未完成，请稍后重试');
  }
}

// An existing controller already serves the local copy.
if('serviceWorker' in navigator && !navigator.serviceWorker.controller && location.protocol.startsWith('http')){
  window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}),{once:true});
}
if(location.hash==='#expense'){
  history.replaceState(null,'',location.pathname+location.search);
  changePage('expense');
}else{
  render();
}
