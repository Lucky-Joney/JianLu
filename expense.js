const Expense = (() => {
  const CATS=[['交通','🚕','#3B82F6'],['餐饮','🍜','#FF7A59'],['住宿','🏨','#6C5CE7'],['办公','📎','#14C8A8'],['通讯','📱','#FF5C8A'],['差旅','✈️','#FFB020'],['招待','🥂','#A855F7'],['其他','🧾','#8A8FA8']];
  const ST={draft:['待提交','#2F6FE0','#E8F0FE'],sub:['审批中','#C98200','#FFF3DB'],paid:['已报销','#0B9B80','#DDF8F2'],rej:['已驳回','#E5484D','#FFE8E9']};
  const PAY=['微信','支付宝','银行卡','现金','公司卡'],PRJ0=['日常'];const prjs=()=>[...new Set([...PRJ0,...(S.prjs||[])])];
  const pad=n=>String(n).padStart(2,'0'),ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  const ago=n=>{const d=new Date();d.setDate(d.getDate()-n);return ymd(d)};
  const money=n=>'¥'+Number(n).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
  const sum=a=>a.reduce((s,r)=>s+r.amt,0),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function readState(){
    let stored;
    try{stored=JSON.parse(localStorage.getItem(expenseKey)||'null')}catch{}
    return {
      recs:Array.isArray(stored?.recs)?stored.recs:[],
      budget:Number.isFinite(stored?.budget)&&stored.budget>=0?stored.budget:5000,
      prjs:Array.isArray(stored?.prjs)?stored.prjs:[],
      filter:'all',q:'',tab:'home',multi:false,pick:[]
    };
  }
  let S, main, nav, overlays, actions;
  const $=selector=>main?.querySelector(selector)||overlays?.querySelector(selector);
  const toast=message=>actions.toast(message);

  function save({records=S.recs,budget=S.budget}={}){
    try{
      localStorage.setItem(expenseKey,JSON.stringify({recs:records,budget,prjs:S.prjs}));
      return true;
    }catch{
      toast('本机存储空间不足，费用数据未能保存');
      return false;
    }
  }

  function mount(content, navigation, dialogs, shellActions){
    unmount();
    main=content;
    nav=navigation;
    overlays=dialogs;
    actions=shellActions;
    overlays.hidden=false;
    S=readState();
    render();
    anim();
  }
  function unmount(){
    clearTimeout(anim.t);
    if(overlays){
      closeSheet();
      $('#lb').classList.remove('on');
      $('#sheet').replaceChildren();
      overlays.hidden=true;
    }
    main=nav=overlays=null;
    F={};
  }

  function go(t,f){
   const samePage=S.tab===t;
   const filterChanged=!!f&&S.filter!==f;
   // Tapping an already-selected navigation item is not a refresh action.
   if(samePage&&!filterChanged)return;
   S.tab=t;
   if(f)S.filter=f;
   S.multi=false;S.pick=[];
   render();
   if(!samePage){main.parentElement.scrollTop=0;anim();}
  }
  function setFilter(f){
   // Selecting the active category should not rerender the list or replay animation.
   if(S.filter===f)return;
   S.filter=f;S.multi=false;S.pick=[];
   const scroll=main.parentElement.scrollTop;
   render();
   main.parentElement.scrollTop=scroll;
  }
  function anim(){const m=main;m.classList.remove('enter');if(document.documentElement.classList.contains('motion-off')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;void m.offsetWidth;m.classList.add('enter');clearTimeout(anim.t);anim.t=setTimeout(()=>m.classList.remove('enter'),1100);
   m.querySelectorAll('[data-n]').forEach(e=>{const v=+e.dataset.n,t0=performance.now(),f=t=>{const p=Math.min(1,(t-t0)/800);e.textContent=money(v*(1-Math.pow(1-p,3)));if(p<1)requestAnimationFrame(f)};requestAnimationFrame(f)})}
  const ym=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1);
  function item(r){const c=CATS[r.cat],s=ST[r.st],on=S.pick.includes(r.id);
   const cb=S.multi&&r.st===pickStatus()?`<button type="button" class="cb ${on?'on':''}" role="checkbox" aria-checked="${on}" aria-label="选择 ${esc(r.title)}" onclick="event.stopPropagation();Expense.pk(${r.id})">${on?'✓':''}</button>`:'';
   return `<div class="it" onclick="${S.multi?(r.st===pickStatus()?`Expense.pk(${r.id})`:''):`Expense.openDetail(${r.id})`}">${cb}<div class="ic" style="background:${c[2]}22">${c[1]}</div><div class="mid"><b>${esc(r.title)}</b><small>${r.date.slice(5)} · ${esc(r.prj)} · ${esc(r.pay)}${(r.atts||[]).length?' · 📎'+r.atts.length:''}</small></div><div class="r"><b>${money(r.amt)}</b><span class="tag" style="color:${s[1]};background:${s[2]}">${s[0]}</span></div></div>`}
  function home(){const m=ym(),mr=S.recs.filter(r=>r.date.startsWith(m)),tot=sum(mr),pct=S.budget>0?Math.min(100,tot/S.budget*100):0;
   const by=k=>sum(S.recs.filter(r=>r.st==k));
   const cs=CATS.map((c,i)=>[c,sum(mr.filter(r=>r.cat==i))]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
   let acc=0;const grad=cs.length?cs.map(([c,v])=>{const a=acc/tot*100;acc+=v;return `${c[2]} ${a}% ${acc/tot*100}%`}).join(','):'var(--border) 0 100%';
   return `<div class="hero"><small>本月已记账</small><div class="big" data-n="${tot}">${money(tot)}</div><div class="bar"><i style="width:${pct}%"></i></div><div class="meta"><span>预算 ${money(S.budget)}</span><span>${tot>S.budget?'已超支 '+money(tot-S.budget):'剩余 '+money(S.budget-tot)}</span></div></div>
   <div class="stats"><div class="stat" style="border-color:var(--b)" onclick="Expense.go('list','draft')"><small>待提交</small><b data-n="${by('draft')}">${money(by('draft'))}</b></div><div class="stat" style="border-color:var(--y)" onclick="Expense.go('list','sub')"><small>审批中</small><b data-n="${by('sub')}">${money(by('sub'))}</b></div><div class="stat" style="border-color:var(--t)" onclick="Expense.go('list','paid')"><small>已报销</small><b data-n="${by('paid')}">${money(by('paid'))}</b></div></div>
   <h2>本月支出构成</h2><div class="card donut"><div class="ring" style="background:conic-gradient(${grad})"><div><span><b>${mr.length} 笔</b>本月</span></div></div><div class="lg">${cs.length?cs.slice(0,5).map(([c,v])=>`<span><em style="background:${c[2]}"></em>${c[0]}<s>${money(v)}</s></span>`).join(''):'<span>本月还没有记录</span>'}</div></div>
   <h2>最近记录<button class="text-action" onclick="Expense.go('list','all')">查看全部</button></h2>${S.recs.length?[...S.recs].sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id).slice(0,5).map(item).join(''):'<div class="card empty">暂无费用记录</div>'}`}
  // Preserve the existing draft batch flow; the approval filter has its own paid flow.
  function pickStatus(){return S.filter==='sub'?'sub':'draft'}
  function visibleRecords(){
   const q=S.q.trim();
   return S.recs.filter(r=>(S.filter==='all'||r.st===S.filter)&&(!q||(r.title+r.note+CATS[r.cat][0]+r.prj).includes(q)))
    .sort((x,y)=>y.date.localeCompare(x.date)||y.id-x.id);
  }
  function eligibleRecords(){return visibleRecords().filter(r=>r.st===pickStatus())}
  function selectedRecords(){return eligibleRecords().filter(r=>S.pick.includes(r.id))}
  function bulkHtml(){
   if(!S.multi)return '';
   const eligible=eligibleRecords(), selected=selectedRecords(), all=eligible.length>0&&selected.length===eligible.length;
   return `<div class="pickbar"><div class="pickbar-info"><small>仅“${ST[pickStatus()][0]}”记录可勾选</small><span>已选 ${selected.length} 笔 · ${money(sum(selected))}</span></div>
    <div class="pickbar-actions"><button type="button" onclick="Expense.toggleAll()" ${eligible.length?'':'disabled'}>${all?'取消全选':'全选'}</button><button type="button" onclick="Expense.submitPick()" ${selected.length?'':'disabled'}>${pickStatus()==='sub'?'批量标记已报销':'提交报销单'}</button></div></div>`;
  }
  function list(){
   const fs=[['all','全部'],...Object.entries(ST).map(([k,v])=>[k,v[0]])];
   const canMulti=['all','draft','sub'].includes(S.filter);
   return `<div class="top"><b>报销记录</b>${canMulti?`<button class="btn s" style="padding:8px 14px" onclick="Expense.toggleMulti()">${S.multi?'取消':'多选'}</button>`:''}</div>
   <input class="search" id="q" placeholder="🔍 搜索事由、分类、项目" value="${esc(S.q)}" oninput="Expense.search(this.value)">
   <div class="chips">${fs.map(f=>`<button class="chip ${S.filter==f[0]?'on':''}" onclick="Expense.setFilter('${f[0]}')">${f[1]}</button>`).join('')}</div>
   <div id="bulk" class="bulk-tools">${bulkHtml()}</div>
   <div id="ls" style="margin-top:8px">${lsHtml(visibleRecords())}</div>`;
  }
  function lsHtml(a){return a.length?`<div class="row" style="margin-bottom:8px;color:var(--sub);font-size:12px"><span>共 ${a.length} 笔</span><span>合计 ${money(sum(a))}</span></div>`+a.map(item).join(''):'<div class="empty">🗂️<br>没有符合条件的记录<br>点下方 ＋ 记一笔</div>'}
  function sl(){
   if(S.multi){const eligible=new Set(eligibleRecords().map(r=>r.id));S.pick=S.pick.filter(id=>eligible.has(id))}
   $('#ls').innerHTML=lsHtml(visibleRecords());
   $('#bulk').innerHTML=bulkHtml();
  }
  function pk(id){
   if(!S.multi||!eligibleRecords().some(r=>r.id===id))return;
   const i=S.pick.indexOf(id);i<0?S.pick.push(id):S.pick.splice(i,1);sl();
  }
  function toggleAll(){
   if(!S.multi)return;
   const eligible=eligibleRecords();
   S.pick=eligible.length&&eligible.every(r=>S.pick.includes(r.id))?[]:eligible.map(r=>r.id);
   sl();
  }
  async function submitPick(){
   if(!S.multi)return;
   const selected=selectedRecords(), from=pickStatus(), to=from==='sub'?'paid':'sub';
   if(!selected.length)return;
   const state=S, ids=new Set(selected.map(r=>r.id));
   if(from==='sub'&&!await actions.confirmAction('确认将选中的 '+selected.length+' 笔（'+money(sum(selected))+'）标记为已报销？'))return;
   if(!main||S!==state||S.tab!=='list'||!S.multi||pickStatus()!==from)return;
   const records=S.recs.map(r=>ids.has(r.id)&&r.st===from?{...r,st:to}:r);
   if(!save({records}))return;
   S.recs=records;S.multi=false;S.pick=[];render();
   toast(to==='paid'?'已标记 '+selected.length+' 笔为已报销':'已提交 '+selected.length+' 笔，报销单 BX'+Date.now().toString().slice(-6));
  }
  function stats(){const now=new Date(),ms=[];for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1);ms.push([d.getMonth()+1+'月',ym(d)])}
   const vs=ms.map(m=>sum(S.recs.filter(r=>r.date.startsWith(m[1])))),mx=Math.max(...vs,1);
   const all=sum(S.recs),cs=CATS.map((c,i)=>[c,sum(S.recs.filter(r=>r.cat==i))]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
   const ks=Object.keys(ST),sv=ks.map(k=>sum(S.recs.filter(r=>r.st==k)));
   const avg=S.recs.length?all/S.recs.length:0;
   return `<div class="top"><b>数据统计</b></div>
   <div class="stats" style="margin:0 0 12px"><div class="stat" style="border-color:var(--p)"><small>累计</small><b>${money(all)}</b></div><div class="stat" style="border-color:var(--c)"><small>笔数</small><b>${S.recs.length} 笔</b></div><div class="stat" style="border-color:var(--t)"><small>单笔均值</small><b>${money(avg)}</b></div></div>
   <div class="card"><b>近 6 个月趋势</b><div class="cols">${vs.map((v,i)=>`<div class="col ${i==5?'cur':''}"><span>${v?Math.round(v):''}</span><i style="height:${Math.max(4,v/mx*100)}px"></i>${ms[i][0]}</div>`).join('')}</div></div>
   <h2>分类排行</h2><div class="card">${cs.map(([c,v])=>`<div class="rk"><div class="row"><span>${c[1]} ${c[0]}</span><span>${money(v)} · ${Math.round(v/all*100)}%</span></div><div class="bar"><i style="width:${v/cs[0][1]*100}%;background:${c[2]}"></i></div></div>`).join('')}</div>
   <h2>报销进度</h2><div class="card"><div class="stk">${ks.map((k,i)=>`<i style="width:${all?sv[i]/all*100:0}%;background:${ST[k][1]}"></i>`).join('')}</div>${ks.map((k,i)=>`<div class="kv"><span style="color:${ST[k][1]}">● ${ST[k][0]}</span><span>${money(sv[i])}</span></div>`).join('')}</div>`}
  function settings(){
    return `<section class="panel">
      <div class="expense-setting">
        <label for="expense-budget">月度预算（元）</label>
        <input class="input" id="expense-budget" type="number" inputmode="decimal"
          min="0" step="0.01" value="${S.budget}" onchange="Expense.setBudget(this)">
      </div>
    </section>
    <section class="panel">
      <h3>自定义项目</h3>
      <button class="button alt full" type="button" onclick="Expense.manageProjects()">管理项目</button>
    </section>`;
  }

  function manageProjects(){const ls=(S.prjs||[]).map((v,i)=>`<div class="kv"><span>${esc(v)}</span><button class="btn d" style="padding:6px 10px" onclick="Expense.removeProject(${i})">删除</button></div>`).join('');$('#sheet').innerHTML=`<h3>项目管理 <a onclick="Expense.closeSheet()">✕</a></h3><p style="color:var(--sub)">新增的项目下次记账仍可选择；删除项目不会删除历史账目。</p>${ls||'<div class="empty">还没有自定义项目</div>'}<div class="row"><input class="fi" id="projectName" maxlength="30" placeholder="输入项目名称"><button class="btn" onclick="Expense.createProject()">添加</button></div>`;$('#mask').classList.add('on')}
  function createProject(){const v=$('#projectName').value.trim();if(!v)return toast('请输入项目名称');if(prjs().includes(v))return toast('项目已存在');S.prjs.push(v);save();manageProjects();toast('项目已添加')}
  function removeProject(i){const v=S.prjs[i];askConfirm('删除项目「'+v+'」？历史记录不受影响。',()=>{S.prjs.splice(i,1);save();manageProjects()})}
  async function askConfirm(message,onYes){if(await actions.confirmAction(message))onYes()}
  let F={};
  function openAdd(id,cam){const r=id?S.recs.find(x=>x.id==id):null;F=r?{...r,atts:[...(r.atts||[])]}:{id:0,title:'',amt:'',cat:1,date:ago(0),pay:'微信',prj:'日常',inv:false,note:'',atts:[]};$('#sheet').scrollTop=0;sheetAdd(!!r);if(cam)setTimeout(()=>$('#up')?.scrollIntoView({block:'center'}),60)}
  function sheetAdd(edit){const st0=$('#sheet').scrollTop;const w=(arr,k)=>arr.map((x,i)=>`<button class="chip ${F[k]==x?'on':''}" style="background:${F[k]==x?'':'var(--canvas)'}" onclick="Expense.selectOption('${k}',${i})">${esc(x)}</button>`).join('');
   $('#sheet').innerHTML=`<h3><span>${edit?'编辑报销':'记一笔'}</span><a onclick="Expense.closeSheet()" style="color:var(--sub)">✕</a></h3>
   <label for="fa">金额（元）</label>
   <div class="amount-entry">
     <span aria-hidden="true">¥</span>
     <input id="fa" type="number" inputmode="decimal" step="any" placeholder="0.00" value="${esc(F.amt)}" oninput="Expense.setField('amt',this.value)">
   </div>
   <label>分类</label><div class="cg">${CATS.map((c,i)=>`<button class="${F.cat==i?'on':''}" onclick="Expense.selectOption('cat',${i})"><i>${c[1]}</i>${c[0]}</button>`).join('')}</div>
   <label>事由</label><input class="fi" placeholder="例如：客户午餐" value="${esc(F.title)}" oninput="Expense.setField('title',this.value)">
   <label for="expense-date">日期</label>
   <span class="picker-control">
     <input id="expense-date" type="date" value="${esc(F.date)}" onchange="Expense.setField('date',this.value)">
   </span>
   <label>所属项目<span style="float:right">共 ${prjs().length} 个，可自定义</span></label><div class="wrap">${w(prjs(),'prj')}</div><div class="row" style="gap:8px;margin-top:10px"><input class="fi" id="np" maxlength="12" placeholder="没有合适的？自定义项目名称"><button class="btn s" style="padding:11px 14px;flex:none" onclick="Expense.addPrj()">添加</button></div>
   <label>支付方式</label><div class="wrap">${w(PAY,'pay')}</div>
   <label id="up">上传票据<span style="float:right">${F.atts.length} 个附件</span></label><button class="drop" onclick="Expense.chooseFile('fi')">🖼️ 上传票据图片（可多选）</button><input id="fi" type="file" accept="image/*" multiple hidden onchange="Expense.addImgs(this.files)"><div class="row" style="gap:8px;margin-top:10px"><input class="fi" id="lk" placeholder="或粘贴票据链接（电子发票、网盘等）"><button class="btn s" style="padding:11px 14px;flex:none" onclick="Expense.addLink()">添加</button></div>${F.atts.length?`<div class="atts">${F.atts.map((a,i)=>att(a,i,1)).join('')}</div>`:''}
   <label>备注</label><input class="fi" placeholder="选填" value="${esc(F.note)}" oninput="Expense.setField('note',this.value)">
   <div class="act"><button class="btn" onclick="Expense.saveAdd()">保存</button></div>`;$('#mask').classList.add('on');$('#sheet').scrollTop=st0}
  function saveAdd(){
    const amount=Number(F.amt);
    if(!(amount>0) || !Number.isFinite(amount))return toast('请输入有效金额');
    const title=F.title.trim() || CATS[F.cat][0]+'费用';
    const next={...F,amt:amount,title,inv:F.atts.length>0};
    const records=F.id
      ? S.recs.map(record=>record.id===F.id?next:record)
      : [...S.recs,{...next,id:Date.now(),st:'draft'}];
    if(!save({records}))return;
    S.recs=records;
    closeSheet();
    render();
    toast('已保存');
  }
  function att(a,i,rm,rid){const x=rm?`<b class="x" onclick="Expense.removeAttachment(${i})">✕</b>`:'';
   if(a.t=='img')return `<div class="at" ${rm?'':`onclick="Expense.viewImg(${rid},${i})"`}><img src="${a.d}" alt="票据图片">${x}</div>`;
   let h='链接';try{h=new URL(a.u).hostname}catch(e){}
   return rm?`<div class="at lk"><span>🔗</span>${esc(h)}${x}</div>`:`<a class="at lk" href="${esc(a.u)}" target="_blank" rel="noopener noreferrer"><span>🔗</span>${esc(h)}</a>`}
  function viewImg(rid,i){$('#lbi').src=S.recs.find(r=>r.id==rid).atts[i].d;$('#lb').classList.add('on')}
  function addImgs(fs){const draft=F;[...fs].forEach(f=>{const rd=new FileReader();rd.onload=()=>{const im=new Image();im.onload=()=>{if(!main||F!==draft)return;const k=Math.min(1,900/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);F.atts.push({t:'img',d:c.toDataURL('image/jpeg',.7)});sheetAdd(!!F.id)};im.onerror=()=>toast('图片无法读取');im.src=rd.result};rd.readAsDataURL(f)})}
  function addLink(){const v=$('#lk').value.trim();if(!v)return toast('请先粘贴链接');let u;try{u=new URL(/^https?:\/\//i.test(v)?v:'https://'+v);if(!/^https?:$/.test(u.protocol))throw 0}catch(e){return toast('链接格式不正确')}F.atts.push({t:'link',u:u.href});sheetAdd(!!F.id)}
  function addPrj(){const v=$('#np').value.trim();if(!v)return toast('请输入项目名称');if(!prjs().includes(v)){S.prjs=S.prjs||[];S.prjs.push(v);save()}F.prj=v;sheetAdd(!!F.id)}
  function closeSheet(){$('#mask').classList.remove('on')}
  function setSt(id,s){S.recs.find(r=>r.id==id).st=s;save();closeSheet();render();toast('状态已更新：'+ST[s][0])}
  function del(id){askConfirm('删除这条记录？',()=>{S.recs=S.recs.filter(r=>r.id!=id);save();closeSheet();render()})}
  function openDetail(id){const r=S.recs.find(x=>x.id==id),c=CATS[r.cat],s=ST[r.st];
   const lv={draft:0,sub:1,paid:2,rej:1}[r.st];
   const st=`<div class="steps"><div class="ok"><i></i>已记录</div><div class="${lv>=1?(r.st=='rej'?'no':'ok'):''}"><i></i>${r.st=='rej'?'已驳回':'审批中'}</div><div class="${lv>=2?'ok':''}"><i></i>已报销</div></div>`;
   const B={draft:`<button class="btn" onclick="Expense.setSt(${id},'sub')">提交报销</button><button class="btn s" onclick="Expense.closeSheet();Expense.openAdd(${id})">编辑</button>`,sub:`<button class="btn g" onclick="Expense.setSt(${id},'paid')">标记已报销</button><button class="btn d" onclick="Expense.setSt(${id},'rej')">驳回</button><button class="btn s" onclick="Expense.setSt(${id},'draft')">撤回</button>`,paid:`<button class="btn s" onclick="Expense.setSt(${id},'draft')">撤回到待提交</button>`,rej:`<button class="btn" onclick="Expense.setSt(${id},'draft')">修改后重新提交</button><button class="btn s" onclick="Expense.closeSheet();Expense.openAdd(${id})">编辑</button>`}[r.st];
   $('#sheet').innerHTML=`<h3><span></span><a onclick="Expense.closeSheet()" style="color:var(--sub)">✕</a></h3><div style="text-align:center"><div class="ic" style="background:${c[2]}22;margin:0 auto 8px;width:56px;height:56px;font-size:28px">${c[1]}</div><b style="font-size:30px">${money(r.amt)}</b><div><span class="tag" style="color:${s[1]};background:${s[2]}">${s[0]}</span></div></div>${st}
   <div class="kv"><span>事由</span><span>${esc(r.title)}</span></div><div class="kv"><span>分类</span><span>${c[0]}</span></div><div class="kv"><span>日期</span><span>${r.date}</span></div><div class="kv"><span>项目</span><span>${esc(r.prj)}</span></div><div class="kv"><span>支付方式</span><span>${esc(r.pay)}</span></div><div class="kv"><span>票据</span><span>${(r.atts||[]).length?r.atts.length+' 个附件':'未附'}</span></div>${(r.atts||[]).length?`<div class="atts" style="margin-bottom:6px">${r.atts.map((a,i)=>att(a,i,0,r.id)).join('')}</div>`:''}${r.note?`<div class="kv"><span>备注</span><span>${esc(r.note)}</span></div>`:''}
   <div class="act">${B}<button class="btn d" style="flex:0 0 auto" onclick="Expense.del(${id})">删除</button></div>`;$('#mask').classList.add('on')}
  function render(){
    if(!main?.isConnected)return;
    main.innerHTML={home,list,stats,settings}[S.tab]();
    if(!nav.children.length){
      nav.innerHTML=[['home','首页'],['list','记录'],['add','＋'],['stats','统计'],['settings','设置']].map(([key,label])=>
        key==='add'
          ? `<button class="expense-add" type="button" onclick="Expense.openAdd()" aria-label="记一笔"><span aria-hidden="true">${label}</span></button>`
          : `<button onclick="Expense.go('${key}')" data-t="${key}">${label}</button>`
      ).join('');
    }
    nav.querySelectorAll('button[data-t]').forEach(button=>{
      const active=button.dataset.t===S.tab;
      button.classList.toggle('active',active);
      if(active)button.setAttribute('aria-current','page');
      else button.removeAttribute('aria-current');
    });
  }

  function toggleMulti(){if(!['all','draft','sub'].includes(S.filter))return;S.multi=!S.multi;S.pick=[];render()}
  function search(value){S.q=value;sl()}
  function setBudget(input){
    const budget=input.valueAsNumber;
    if(!Number.isFinite(budget)||budget<0){
      input.value=S.budget;
      toast('请输入有效的预算金额');
      return;
    }
    if(budget===S.budget)return;
    if(!save({budget})){
      input.value=S.budget;
      return;
    }
    S.budget=budget;
    toast('预算已更新');
  }
  function chooseFile(id){$('#'+id).click()}
  function selectOption(field,index){
    F[field]=field==='cat'?index:(field==='prj'?prjs():PAY)[index];
    sheetAdd(!!F.id);
  }
  function setField(field,value){F[field]=value}
  function removeAttachment(index){F.atts.splice(index,1);sheetAdd(!!F.id)}

  return {mount, unmount,
    addImgs, addLink, addPrj, chooseFile, closeSheet, createProject,
    del, go, manageProjects, openAdd, openDetail, pk,
    removeAttachment, removeProject, saveAdd, search, selectOption,
    setBudget, setField, setFilter, setSt, submitPick, toggleAll, toggleMulti, viewImg
  };
})();
