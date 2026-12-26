const $=(s)=>document.querySelector(s), m=L.formatMoney, D=L.DENOMINATIONS;
const COL=['#2a9d9a','#b5654a','#4e9a4a','#b0569a','#3f79c2','#c9a227','#4a5f8f','#8a7a6a','#9a8f5a'];
const NAMES={savings:'Tiết kiệm (60%)',needs:'Nhu cầu (25%)',spending:'Chi tiêu (15%)'};
let S=L.normalizeAppData({}),R=null,W=L.emptyCashCounts(),msg='',armed='',open={};
const why={c:'',w:''},esc=s=>String(s||'').replace(/[&<>"]/g,ch=>'&#'+ch.charCodeAt(0)+';');
const whyBox=(k,hint)=>`<label>Lý do (không bắt buộc)<input style="width:100%" data-why="${k}" maxlength="100" value="${esc(why[k])}" placeholder="${hint}"></label>`;
const sum=c=>D.reduce((t,d)=>t+d*c[d],0);
const list=c=>D.filter(d=>c[d]).map(d=>c[d]+' × '+L.formatDenomination(d)).join(', ')||'Không có tờ nào';
let offline=false,col=null,ready=false,timer=null,busy=0,latest=null,status='Đang tải dữ liệu của bạn…',queue=Promise.resolve();
const known=new Map();
const key=h=>h.id.replace(/[^A-Za-z0-9_-]/g,'_');
function save(){if(!ready)return;if(offline){try{localStorage.setItem(L.STORAGE_KEY,JSON.stringify(S))}catch{msg='Không lưu được trên trình duyệt này.'}return}clearTimeout(timer);timer=setTimeout(flush,400)}
function flush(){timer=null;busy++;queue=queue.then(async()=>{
 const put=async(id,o)=>{const j=JSON.stringify(o);if(known.get(id)!==j){await col.doc(id).set(JSON.parse(j));known.set(id,j)}};
 await put('state',{piggyBank:S.piggyBank,savingsGoal:S.savingsGoal,spendingLimits:S.spendingLimits,currentCounts:S.currentCounts});
 const keep=new Set(['state']);for(const h of S.history){keep.add(key(h));await put(key(h),h)}
 for(const id of [...known.keys()])if(!keep.has(id)){await col.doc(id).delete();known.delete(id)}
}).catch(()=>{msg='Chưa lưu được lên tài khoản. Kiểm tra mạng và quyền truy cập, rồi tải lại trang.';render()}).finally(()=>{busy--;apply()})}
function apply(){if(!latest||busy||timer)return;
 if(document.activeElement?.tagName==='INPUT'){setTimeout(apply,1000);return}
 const docs=latest.docs.map(d=>d.data()),st=docs.find(d=>d.piggyBank),hs=docs.filter(d=>!d.piggyBank);latest=null;
 S=L.normalizeAppData({...(st||{}),history:hs});S.history.sort((a,b)=>b.timestamp.localeCompare(a.timestamp));
 known.clear();if(st)known.set('state',JSON.stringify(st));hs.forEach(h=>known.set(key(h),JSON.stringify(h)));
 D.forEach(d=>W[d]=Math.min(W[d],S.piggyBank[d]));R=null;ready=true;status='';render()}
async function start(){
 if(!window.claude){offline=true;S=L.readAppData();ready=true;status='';render();return}
 const fail=t=>{if(!ready){status=t;render()}};
 setTimeout(()=>fail('Chưa tải được dữ liệu. Hãy kiểm tra mạng và đăng nhập Claude, rồi tải lại trang.'),10000);
 try{const c=window.claude,db=await c?.use('db'),user=await c?.use('user');
  if(!db||!user)return fail('Bạn cần đăng nhập tài khoản Claude để dùng trang này.');
  col=db.collection('data/users/'+await user.id());
  col.onSnapshot(q=>{if(!ready&&q.metadata?.fromCache)return;latest=q;apply()},()=>fail('Không đọc được dữ liệu của tài khoản này.'));
 }catch{fail('Không kết nối được tài khoản. Hãy tải lại trang.')}}
const local=()=>{try{return localStorage.getItem(L.STORAGE_KEY)}catch{return null}};
const INFO={savings:['Tiết kiệm','#438764','Cất riêng cho những dự định dài hạn và ngày cần yên tâm.'],needs:['Nhu cầu','#4b82a5','Dành cho những khoản cần thiết trong nhịp sống hằng ngày.'],spending:['Chi tiêu','#dc9145','Một phần linh hoạt để tận hưởng và chăm sóc bản thân.']};
const rows=(c,k,ds)=>'<div class="grid">'+ds.map(d=>`<div class="cell"><div><b>${m(d)}</b> <small>mỗi tờ</small></div><div class="step"><button data-a="step" data-k="${k}" data-d="${d}" data-v="-1" aria-label="Bớt ${m(d)}">−</button><input type="number" inputmode="numeric" min="0" value="${c[d]}" data-k="${k}" data-d="${d}" aria-label="Số tờ ${m(d)}"><button data-a="step" data-k="${k}" data-d="${d}" data-v="1" aria-label="Thêm ${m(d)}">+</button></div></div>`).join('')+'</div>';
const chips=c=>D.filter(d=>c[d]).map(d=>`<span class="chip"><b>${m(d)}</b> × ${c[d]}</span>`).join('')||'<span class="chip">Chưa có tờ tiền nào</span>';
function goal(){const g=S.savingsGoal,cur=sum(S.piggyBank),p=g?Math.min(100,cur/g.amount*100):0;
 return `<section class="card"><h2>Mục tiêu tiết kiệm</h2>${g?`<p><b id="gn"></b><br>${m(cur)} / ${m(g.amount)}${g.dueDate?'<br><small>Hạn '+g.dueDate.split('-').reverse().join('/')+'</small>':''}</p><div class="bar"><i style="width:${p}%"></i></div><small>${Math.floor(p)}% hoàn thành</small>`:'<p class="mute">Đặt một đích đến để heo đất có thêm động lực.</p>'}
 ${sec('g',g?'Sửa mục tiêu':'Tạo mục tiêu',`<label>Tên mục tiêu<input id="gname"></label><label>Số tiền (đồng)<input id="gamt" type="number" inputmode="numeric" value="${g?.amount||''}"></label><label>Ngày hạn (không bắt buộc)<input id="gdue" type="date" value="${g?.dueDate||''}"></label><p class="row"><button data-a="goal">Lưu mục tiêu</button>${g?btn('delgoal','Xóa mục tiêu'):''}</p>`)}</section>`}
let range='30';
const short=v=>v>=1e6?+(v/1e6).toFixed(1)+'tr':v>=1e3?Math.round(v/1e3)+'k':String(v);
function chart(pts,series,refs,line){
 const W=Math.max(320,pts.length*64+60),max=Math.max(1,...pts.flatMap(p=>series.map(s=>p[s[0]])),...refs.map(r=>r[0]||0))*1.1,y=v=>160-v/max*145,step=(W-56)/pts.length,x=i=>48+step*(i+.5);
 let s=[0,.5,1].map(f=>`<path d="M48 ${y(max*f)}H${W}" stroke="var(--line)" stroke-dasharray="3 5"/><text x="44" y="${y(max*f)+4}" text-anchor="end">${short(Math.round(max*f))}</text>`).join('');
 s+=refs.filter(r=>r[0]).map(([v,c,t])=>`<path d="M48 ${y(v)}H${W}" stroke="${c}" stroke-dasharray="6 4"/><text x="52" y="${y(v)-3}">${t}</text>`).join('');
 if(line)s+=`<polyline fill="none" stroke="${series[0][1]}" stroke-width="3" points="${pts.map((p,i)=>x(i)+','+y(p[series[0][0]])).join(' ')}"/>`;
 pts.forEach((p,i)=>{series.forEach(([k,c,n],j)=>{const tip=`<title>${n}: ${m(p[k])}</title>`;s+=line?`<circle cx="${x(i)}" cy="${y(p[k])}" r="5" fill="${c}">${tip}</circle>`:`<rect x="${x(i)-18+j*19}" y="${y(p[k])}" width="17" height="${160-y(p[k])}" rx="3" fill="${c}">${tip}</rect>`;s+=`<text x="${x(i)+(line?0:j*19-9)}" y="${y(p[k])-7-(line?0:j*10)}" text-anchor="middle">${short(p[k])}</text>`});if(line&&p.reason)s+=`<text x="${x(i)}" y="${y(p.balance)+18}" text-anchor="middle">${esc(p.reason.length>10?p.reason.slice(0,9)+'…':p.reason)}<title>${esc(p.reason)}</title></text>`;s+=`<text x="${x(i)}" y="178" text-anchor="middle">${p.label}</text>`});
 return `<div class="scroll"><svg width="${W}" height="185" viewBox="0 0 ${W} 185" role="img">${s}</svg></div>`}
function stats(){
 let bal=sum(S.piggyBank);
 const all=[...S.history].sort((a,b)=>b.timestamp.localeCompare(a.timestamp)).map(h=>{const d=new Date(h.timestamp),w=id=>h.wallets?.find(v=>v.id===id);const p={reason:h.kind==='withdrawal'?h.reason:'',label:d.getDate()+'/'+(d.getMonth()+1),time:d.getTime(),kind:h.kind,balance:Math.max(0,bal),needs:w('needs')?.total||0,spending:w('spending')?.total||0};
  bal+=h.kind==='withdrawal'?h.total:-(w('savings')?.total||0);return p}).reverse();
 const from=new Date();from.setHours(0,0,0,0);from.setDate(from.getDate()-range+1);
 const pts=range==='all'?all:all.filter(p=>p.time>=from.getTime()),sp=pts.filter(p=>p.kind==='split'),l=S.spendingLimits;
 return `<section class="card"><p class="eye">Nhìn lại dòng tiền</p><h2>Thống kê</h2><div class="row">${[['7','7 ngày'],['30','30 ngày'],['all','Tất cả']].map(([v,t])=>`<button data-a="range" data-v="${v}" aria-pressed="${range===v}">${t}</button>`).join('')}</div>
 ${pts.length?`<h3>Số dư heo đất</h3>${chart(pts,[['balance','#438764','Số dư']],[[S.savingsGoal?.amount,'#bf922b','Mục tiêu']],true)}${pts.filter(p=>p.kind==='withdrawal').map(p=>`<small style="display:block">Rút ngày ${p.label}: ${esc(p.reason)||'không ghi lý do'}</small>`).join('')}<h3>Nhu cầu và chi tiêu mỗi lần chia</h3><small><span style="color:#527f9d">■</span> Nhu cầu <span style="color:#d28b3e">■</span> Chi tiêu</small>${sp.length?chart(sp,[['needs','#527f9d','Nhu cầu'],['spending','#d28b3e','Chi tiêu']],[[l.needs.min,'#527f9d','Tối thiểu Nhu cầu'],[l.needs.max,'#527f9d','Tối đa Nhu cầu'],[l.spending.min,'#d28b3e','Tối thiểu Chi tiêu'],[l.spending.max,'#d28b3e','Tối đa Chi tiêu']]):'<p class="mute">Chưa có lần chia nào.</p>'}`:'<p class="mute">Chưa có dữ liệu để vẽ biểu đồ. Hãy chia tiền rồi bấm “Xác nhận và lưu”.</p>'}</section>`}
const sec=(id,title,body)=>`<details data-s="${id}" ${open[id]?'open':''}><summary>${title}</summary>${body}</details>`;
const btn=(a,t,cls='')=>`<button class="${cls}" data-a="${a}">${armed===a?'Chạm lần nữa để xác nhận':t}</button>`;
function render(){
 if(status){$('#app').innerHTML=`<h1>Chia tiền 3 ví</h1><p role="status">${status}</p>`;return}
 const c=S.currentCounts, high=D.filter(d=>d>=50000&&S.piggyBank[d]);
 const lim=(w,f,t)=>`<label>${t}<input type="number" inputmode="numeric" data-w="${w}" data-f="${f}" value="${S.spendingLimits[w][f]??''}" placeholder="Không giới hạn"></label>`;
 $('#app').innerHTML=`<header><span class="logo">⇄</span><div><b>Chia tiền 3 ví</b><br><small>Tiền rõ ràng, lòng nhẹ tênh</small></div></header>
 <span class="chip">${new Date().toLocaleDateString('vi-VN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</span>
 <p class="eye">Một cách dịu dàng để quản lý tiền mặt</p><h1>Tiền của bạn, có chỗ để đi.</h1><p class="mute">Chia từng tờ tiền vào những điều quan trọng với bạn.</p>
 <section class="card piggy"><small>🐷 Heo đất tiết kiệm</small><div class="big">${m(sum(S.piggyBank))}</div>${chips(S.piggyBank)}</section>${goal()}
 <p class="mute">${offline?'Dữ liệu được lưu trên trình duyệt này.':'Dữ liệu đồng bộ theo tài khoản Claude của bạn.'}</p>${!offline&&local()&&!S.history.length?'<button class="main" data-a="import">Đưa dữ liệu cũ trên máy này vào tài khoản</button>':''}<p role="status">${msg}</p><section class="card"><p class="eye">Bước 01 · Nhập tiền</p><h2>Bạn có những tờ nào?</h2><p class="mute">Chạm dấu cộng hoặc trừ để nhập số lượng.</p>${rows(c,'c',D)}
 <p class="total"><span>Tổng tiền mặt</span><b>${m(sum(c))}</b></p>${btn('reset','↺ Làm lại')}</section>
 <button class="main" data-a="split" ${sum(c)?'':'disabled'}>⇄ Chia tiền vào 3 ví</button>
 ${R?`<p class="eye">Bước 02 · Kết quả</p><h2 id="kq">Đây là cách chia của bạn</h2>${R.wallets.map(w=>{const[t,col,ex]=INFO[w.id];return `<article class="card wallet" style="--w:${col}"><b>${t}</b> <small>mục tiêu ${w.targetPercent}%</small><div class="big">${m(w.total)}</div><div class="bar"><i style="width:${Math.min(100,w.actualPercent)}%"></i></div><small>Thực tế ${w.actualPercent.toFixed(1)}%</small><p class="mute">${ex}</p>${chips(w.counts)}</article>`}).join('')}${R.notes.map(n=>`<p class="mute">${n}</p>`).join('')}${whyBox('c','Ví dụ: lương tháng 12')}<button class="main" data-a="confirm">✓ Xác nhận và lưu</button>`:''}
 ${stats()}
 ${sec('w','Rút tiền từ heo đất',high.length?high.map(d=>`<div class="note" style="--c:${COL[D.indexOf(d)]}"><b>${m(d)}<br><small>còn ${S.piggyBank[d]} tờ</small></b><input type="number" inputmode="numeric" min="0" max="${S.piggyBank[d]}" value="${W[d]||''}" placeholder="0" data-wd="${d}" aria-label="Số tờ ${m(d)} cần rút"></div>`).join('')+`<p id="wt">Rút ${m(sum(W))}</p>`+whyBox('w','Ví dụ: đóng tiền điện')+btn('withdraw','Rút tiền','main'):'<p class="mute">Heo đất đang trống.</p>')}
 ${sec('h','Lịch sử',(S.history.length?btn('undo','Hoàn tác giao dịch gần nhất'):'<p class="mute">Chưa có giao dịch.</p>')+S.history.map(h=>`<div class="card"><b>${h.kind==='split'?'Chia':'Rút'} ${m(h.total)}</b>${h.reason?'<br>Lý do: '+esc(h.reason):''}<br><small>${new Date(h.timestamp).toLocaleString('vi-VN')}<br>${list(h.counts)}</small></div>`).join(''))}
 ${sec('l','Giới hạn mỗi lần chia',['needs','spending'].map(w=>`<p>${w==='needs'?'Nhu cầu':'Chi tiêu'}</p><div class="row">${lim(w,'min','Tối thiểu (đồng)')}${lim(w,'max','Tối đa (đồng)')}</div>`).join(''))}
 ${sec('b','Sao lưu và khôi phục',`<p class="mute">Chọn tệp JSON đã sao lưu, hoặc dán nội dung vào ô bên dưới.</p><input type="file" id="f" accept=".json,application/json"><textarea id="t" rows="4" aria-label="Nội dung sao lưu"></textarea><div class="row"><button data-a="copy">Sao chép bản sao lưu</button>${btn('restore','Khôi phục')}</div>`)}`;
 if(S.savingsGoal){$('#gn').textContent=S.savingsGoal.name;$('#gname').value=S.savingsGoal.name}
}
let pending='';
document.addEventListener('toggle',e=>{if(e.target.dataset.s)open[e.target.dataset.s]=e.target.open},true);
function set(k,d,v){const o=k==='c'?S.currentCounts:W;v=Math.max(0,Math.floor(v)||0);o[d]=k==='w'?Math.min(v,S.piggyBank[d]):v;if(k==='c'){R=null;save()}render()}
document.addEventListener('input',e=>{const t=e.target,x=t.dataset;
 if(x.why)why[x.why]=t.value;
 if(x.wd){const v=Math.min(Math.max(0,Math.floor(+t.value)||0),S.piggyBank[x.wd]);W[x.wd]=v;if(+t.value>v)t.value=v;armed='';$('#wt').textContent='Rút '+m(sum(W))}});
document.addEventListener('change',e=>{const t=e.target,x=t.dataset;
 if(x.d)set(x.k,x.d,+t.value);
 else if(x.w){S.spendingLimits[x.w][x.f]=+t.value>0?Math.floor(+t.value):null;R=null;save();render()}
 else if(t.id==='f'&&t.files[0])t.files[0].text().then(v=>{$('#t').value=v})});
document.addEventListener('click',async e=>{const b=e.target.closest('[data-a]');if(!b)return;const x=b.dataset,a=x.a;msg='';
 if(a==='step')return set(x.k,x.d,(x.k==='c'?S.currentCounts:W)[x.d]+ +x.v);
 if(a==='import'){S=L.readAppData();try{localStorage.removeItem(L.STORAGE_KEY)}catch{}msg='Đã đưa dữ liệu cũ vào tài khoản.';save();render();return}
 if(a==='range'){range=x.v;render();return}
 if(a==='copy'){const v=L.createBackup(S);try{await navigator.clipboard.writeText(v);b.textContent='Đã sao chép'}catch{$('#t').value=v;$('#t').select()}return}
 if(a==='restore'&&armed!==a)pending=$('#t').value;
 if(['reset','withdraw','undo','restore','delgoal'].includes(a)){
  if(a==='withdraw'&&!sum(W))return;
  if(armed!==a){armed=a;render();if(a==='restore')$('#t').value=pending;return}}
 armed='';
 const now=()=>({id:Date.now()+'-'+Math.random().toString(36).slice(2),timestamp:new Date().toISOString()});
 if(a==='delgoal')S.savingsGoal=null;
 if(a==='goal'){const name=$('#gname').value.trim(),amount=Math.floor(+$('#gamt').value);if(!name||!(amount>0)){b.textContent='Cần nhập tên và số tiền';return}S.savingsGoal={name,amount,dueDate:$('#gdue').value||null};open.g=false;msg='Mục tiêu tiết kiệm đã được lưu.'}
 if(a==='reset'){S.currentCounts=L.emptyCashCounts();R=null}
 if(a==='split')R=L.splitCash(S.currentCounts,S.spendingLimits);
 if(a==='confirm'){const s=R.wallets[0].counts;D.forEach(d=>S.piggyBank[d]+=s[d]);S.history.unshift({...now(),kind:'split',reason:why.c.trim(),total:R.total,counts:{...S.currentCounts},wallets:R.wallets});why.c='';S.currentCounts=L.emptyCashCounts();R=null;msg='Đã lưu. Tiền Tiết kiệm đã vào heo đất.'}
 if(a==='withdraw'){D.forEach(d=>S.piggyBank[d]-=W[d]);S.history.unshift({...now(),kind:'withdrawal',reason:why.w.trim(),total:sum(W),counts:W});msg='Đã rút '+m(sum(W))+'.';W=L.emptyCashCounts();why.w=''}
 if(a==='undo'){const h=S.history.reduce((p,q)=>q.timestamp>p.timestamp?q:p);const s=h.kind==='split'?(h.wallets?.find(w=>w.id==='savings')||L.splitCash(h.counts).wallets[0]).counts:h.counts;D.forEach(d=>{if(d>=50000)S.piggyBank[d]=Math.max(0,S.piggyBank[d]+(h.kind==='split'?-s[d]:s[d]))});S.history=S.history.filter(q=>q!==h);W=L.emptyCashCounts();msg='Đã hoàn tác.'}
 if(a==='restore'){try{S=L.parseBackup(pending);R=null;W=L.emptyCashCounts();msg='Đã khôi phục dữ liệu.'}catch(err){msg=err.message}}
 save();render();if(a==='split')$('#kq').scrollIntoView()});
render();start();
