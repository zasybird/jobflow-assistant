// ==UserScript==
// @name         JobFlow · 求职助手
// @namespace    local.job-helper
// @version      0.4.2
// @description  当前页面岗位筛选与批量确认后自动沟通
// @match        https://www.zhipin.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==
(()=>{'use strict';
const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
const norm=s=>String(s||'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
const txt=e=>(e?.innerText||'').trim();
const titleText=e=>(e?.textContent||'').trim();
const titleNode=e=>e.querySelector('.job-name,.job-name-text');
const detailTitle=e=>titleText(e?.querySelector('.job-detail-info .job-name,.info-primary .name h1')||e?.querySelector('.job-name'));
const selectedCard=e=>e.matches('.job-card-wrap.active')||!!e.querySelector('.job-card-wrap.active');
// Grammar: comma/newline or | = OR; + = AND; parentheses group terms.
function compile(raw){
 const tokens=String(raw||'').normalize('NFKC').split(/([()+|,\n])/).map(x=>x==='\n'||x===','?'|':x.trim()).filter(Boolean);
 if(!tokens.length)return null;
 let i=0;
 function atom(){const t=tokens[i++];if(t==='('){const f=or();if(tokens[i++]!==')')throw Error('缺少右括号');return f;}if(!t||[')', '+','|'].includes(t))throw Error('关键词表达式不完整');const w=norm(t);return v=>v.includes(w);}
 function and(){let a=atom();while(tokens[i]==='+'){i++;const b=atom(),prev=a;a=v=>prev(v)&&b(v);}return a;}
 function or(){let a=and();while(tokens[i]==='|'){i++;const b=and(),prev=a;a=v=>prev(v)||b(v);}return a;}
 const f=or();if(i!==tokens.length)throw Error('关键词表达式格式有误');return v=>f(norm(v));
}
const historyKey='jh_confirmed_v3';
function history(){const a=GM_getValue(historyKey,[]);return new Set(Array.isArray(a)?a:[]);}
function remember(j){const h=history();h.add(j.key);GM_setValue(historyKey,[...h]);}
function jobKey(el,title,company){
 const node=el.matches('[data-job-id],[data-jobid],[data-encrypt-job-id]')?el:el.querySelector('[data-job-id],[data-jobid],[data-encrypt-job-id]');
 const id=node&&(node.getAttribute('data-job-id')||node.getAttribute('data-jobid')||node.getAttribute('data-encrypt-job-id'));
 if(id)return 'id:'+id;
 const link=[...el.querySelectorAll('a[href]')].map(a=>a.getAttribute('href')).find(x=>/\/job_detail\/[^/?#]+/.test(x||''));
 if(link){const m=link.match(/\/job_detail\/([^/?#]+)/);return 'id:'+m[1].replace(/\.html$/,'');}
 const salary=txt(el.querySelector('.salary,.job-salary'));
 const area=txt(el.querySelector('.job-area,.job-area-wrapper,.job-location'));
 return 'fallback:'+norm([title,company,salary,area].join('|'));
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let running=false,stop=false,queue=[];
const host=document.createElement('div');host.style.cssText='position:fixed;bottom:24px;right:24px;z-index:2147483000';document.body.append(host);
const root=host.attachShadow({mode:'open'});root.innerHTML=`<style>*{box-sizing:border-box}section[hidden]{display:none}section{max-height:85vh;overflow:auto;width:350px;max-width:90vw;background:white;color:#182a32;padding:16px;border:1px solid #ccdeda;border-radius:14px;box-shadow:0 8px 32px #0003;font:13px/1.5 system-ui}button{border:0;border-radius:7px;padding:8px 12px;background:#087f78;color:white;cursor:pointer;margin:3px}button:disabled{opacity:.45;cursor:default}input[type=text],input[type=number]{width:100%;padding:7px;border:1px solid #bbc9c9;border-radius:6px;margin-bottom:5px}label{display:block}#list,#log{max-height:170px;overflow:auto;border-top:1px solid #ddd;margin-top:8px}#list label{padding:5px 0;border-bottom:1px solid #eee}small{color:#53676b}</style><button id="toggle">JobFlow 求职助手</button><section hidden><b>JobFlow · v0.4.2</b><p><small>当前页筛选；队列耗尽时等待你手动加载更多岗位，新候选需确认。遇异常停止。</small></p><label>标题包含（+ 同时包含，| 任一包含）<input id="include" type="text" placeholder="(AI|Agent|智能体)+产品经理"></label><label>排除关键词（列表可见内容）<input id="exclude" type="text" placeholder="外包,派遣"></label><label>公司排除<input id="company" type="text" placeholder="公司名称"></label><label>本轮成功投递目标（1–30）<input id="limit" type="number" min="1" max="30" value="3"></label><button id="scan">筛选当前页</button><button id="run">自动投递</button><button id="stop">停止</button><button id="more" disabled>确认新增候选并继续</button><button id="finish" disabled>结束本轮</button><div id="progress" style="padding:6px 0"></div><div id="status" style="padding:6px 0;font-weight:bold" aria-live="polite">待开始</div><button id="copylog">复制诊断日志</button><div id="list"></div><div id="log" aria-live="polite"></div></section>`;
const $=id=>root.getElementById(id), panel=root.querySelector('section');$('toggle').onclick=()=>panel.hidden=!panel.hidden;
for(const id of ['include','exclude','company','limit']){ $(id).value=GM_getValue('jh_'+id,$(id).value);$(id).oninput=()=>{GM_setValue('jh_'+id,$(id).value);if(!running){queue=[];$('list').replaceChildren();}}; }
const logKey='jh_diagnostic_log_v34', runKey='jh_diagnostic_run_v34';
const previousProgress=GM_getValue('jh_last_progress_v4',null);if(previousProgress)$('progress').textContent='上轮记录：成功 '+previousProgress.success+'/'+previousProgress.target+'，检查 '+previousProgress.checked+'；不自动续跑。';const previous=GM_getValue(logKey,[]);let lines=Array.isArray(previous)?previous:[];
function renderLine(line){const d=document.createElement('div');d.textContent=line;$('log').prepend(d);}
for(const line of lines.slice(-100))renderLine(line);
const log=s=>{const line=new Date().toLocaleTimeString()+' '+s;lines.push(line);lines=lines.slice(-200);renderLine(line);$('log').scrollTop=0;$('status').textContent=s;try{GM_setValue(logKey,lines);}catch(e){$('status').textContent=s+'（日志保存失败）';}};
if(GM_getValue(runKey,false)){log('检测到上一次任务未正常结束：可能页面刷新、关闭或脚本上下文被重建。不会自动恢复，请先核对沟通记录。');GM_setValue(runKey,false);panel.hidden=false;}
$('copylog').onclick=async()=>{try{await navigator.clipboard.writeText(lines.join('\n'));$('status').textContent='日志已复制';}catch(e){$('status').textContent='复制失败，请手动选中日志';}};
window.addEventListener('pagehide',()=>{if(running)log('页面正在离开或刷新，当前轮次可能中断。');});
document.addEventListener('visibilitychange',()=>{if(running)log('页面可见状态：'+document.visibilityState);});

let seenRun=new Set(), discovered=0, rejected=0, duplicates=0, pending=[], waiting=false, finish=false, approved=false;
function discover(){let inc,exc,co;inc=compile($('include').value);exc=compile($('exclude').value);co=compile($('company').value);const done=history(), found=[];for(const el of document.querySelectorAll('.card-area,.job-card-wrap,.job-card-box')){if(!visible(el)||el.closest('.job-detail-box,.job-detail-card,.job-detail-container,.job-detail')||(!el.matches('.card-area')&&el.closest('.card-area')))continue;const title=titleText(titleNode(el));if(!title)continue;const all=txt(el),company=txt(el.querySelector('.company-name,.company-text'));const key=jobKey(el,title,company);const oldKey=jobKey(el,txt(titleNode(el)),txt(el.querySelector('.company-name,.company-text')));if(seenRun.has(key))continue;seenRun.add(key);discovered++;if(done.has(key)||done.has(oldKey)||[...el.querySelectorAll('button,a,.btn-startchat')].some(b=>visible(b)&&txt(b)==='继续沟通')){duplicates++;continue;}if((inc&&!inc(title))||(exc&&exc(all))||(co&&co(company||all))){rejected++;continue;}const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=true;label.append(check,document.createTextNode(' '+title+' · '+(company||all.slice(0,75))));$('list').append(label);found.push({el,title,company,key,check});}return found;}
function scan(){if(running)return;queue=[];seenRun=new Set();discovered=rejected=duplicates=0;$('list').replaceChildren();try{queue=discover();log('找到 '+queue.length+' 个候选；已沟通/历史记录排除 '+duplicates+' 个。默认选中，可取消。');}catch(e){log('规则错误：'+e.message);}}
$('more').onclick=()=>{if(waiting&&pending.some(j=>j.check.checked)){approved=true;}};
$('finish').onclick=()=>{finish=true;};
$('scan').onclick=scan;$('stop').onclick=()=>{stop=true;log('已请求停止。');};
const blocker=()=>[...document.querySelectorAll('[role=dialog],.dialog-wrap,.boss-dialog,.geetest_panel,.captcha')].some(visible);
function detail(){const roots=new Set();for(const info of document.querySelectorAll('.job-detail-info')){const box=info.closest('.job-detail-box,.job-detail-card,.job-detail-container,.job-detail,.job-detail-section');if(visible(info)&&visible(box)&&detailTitle(box))roots.add(box);}if(roots.size===1)return [...roots][0];if(roots.size>1)return null;const boxes=[...document.querySelectorAll('.job-detail-box,.job-detail-card,.job-detail-container,.job-detail')].filter(b=>visible(b)&&detailTitle(b));return boxes.length===1?boxes[0]:null;}
// Scope identity checks to the visible job detail, including sibling body.
function detailScope(box){
 if(!box)return null;
 let e=box;
 for(let i=0;e&&i<4;i++,e=e.parentElement){
  if(e===document.body||e===document.documentElement)break;
  if(e.querySelectorAll('.job-detail-header').length===1 && e.querySelector('.job-detail-body,.job-sec-text,.job-detail-section,.job-description,.job-detail-desc,p.desc'))return e;
 }
 return box;
}
function detailCompanyMatches(box,j){
 const scope=detailScope(box);if(!scope||!j.company)return false;
 const names=[...scope.querySelectorAll('.company-name,.company-text,.sider-company .company-name')].filter(visible).map(e=>norm(txt(e)));
 return names.includes(norm(j.company));
}
function identity(box,j,requireCompany=false){
 if(!box||norm(detailTitle(box))!==norm(j.title))return false;
 const scope=detailScope(box);
 const ids=[...scope.querySelectorAll('.job-detail-header[data-job-id],.job-detail-info[data-job-id],.job-detail-header[data-encrypt-job-id],.job-detail-info[data-encrypt-job-id]')];
 if(scope.matches('[data-job-id],[data-encrypt-job-id]'))ids.push(scope);
 const values=ids.map(e=>e.getAttribute('data-job-id')||e.getAttribute('data-encrypt-job-id')).filter(Boolean);
 if(j.key.startsWith('id:')&&values.includes(j.key.slice(3)))return true;
 if(requireCompany)return detailCompanyMatches(box,j)&&selectedCard(j.el);
 return selectedCard(j.el)||detailCompanyMatches(box,j)||(j.company&&norm(txt(box)).includes(norm(j.company)));
}
// Actual page structure supplied by the read-only diagnostic report.
function chatButtons(box){return box?[...box.querySelectorAll('.job-detail-header .job-detail-op a.op-btn.op-btn-chat')].filter(visible):[];}
function chatState(b){if(!b||!b.isConnected||b.disabled||b.hasAttribute('disabled')||b.getAttribute('aria-disabled')==='true'||b.classList.contains('disabled')||b.classList.contains('is-disabled')||getComputedStyle(b).pointerEvents==='none')return 'unavailable';const t=txt(b);return t==='立即沟通'?'ready':t==='继续沟通'?'done':'unknown';}
async function waitFor(fn,ms=5000){const end=Date.now()+ms;while(Date.now()<end&&!stop){if(blocker())return null;const v=fn();if(v)return v;await sleep(200);}return null;}
// The observed success dialog is a normal post-send confirmation, not a challenge.
function greetDialog(){
 const nodes=[...document.querySelectorAll('.zp-start-chat-greet-container')].filter(visible);
 if(nodes.length!==1)return null;
 const node=nodes[0];
 if(!norm(txt(node)).includes(norm('已向BOSS发送消息')))return null;
 return node;
}
function stayButton(node){
 const nodes=[...node.querySelectorAll('.zp-start-chat-greet-footer a,.zp-start-chat-greet-footer button,.zp-start-chat-greet-footer [role=button]')].filter(b=>visible(b)&&norm(txt(b))===norm('留在此页'));
 if(nodes.length!==1)return null;
 const b=nodes[0];
 return b.isConnected&&!b.disabled&&!b.hasAttribute('disabled')&&b.getAttribute('aria-disabled')!=='true'&&!b.classList.contains('disabled')&&!b.classList.contains('is-disabled')&&getComputedStyle(b).pointerEvents!=='none'?b:null;
}
function otherBlocker(greet){return [...document.querySelectorAll('[role=dialog],.dialog-wrap,.boss-dialog,.geetest_panel,.captcha')].some(e=>visible(e)&&(!greet||(!e.contains(greet)&&!greet.contains(e))||e.matches('.geetest_panel,.captcha')));}
async function confirmSent(j,ms=10000){
 const end=Date.now()+ms;
 while(Date.now()<end&&!stop){
  const d=detail();
  if(!identity(d,j,j.sameTitle))return 'unknown';
  const greet=greetDialog();
  if(otherBlocker(greet))return 'unknown';
  if(greet)return greet;
  const fresh=chatButtons(d);
  if(fresh.length===1&&chatState(fresh[0])==='done')return 'done';
  await sleep(200);
 }
 return 'unknown';
}
async function closeSuccessDialog(greet){
 if(stop||otherBlocker(greet)||greetDialog()!==greet)return false;
 const b=stayButton(greet);
 if(!b)return false;
 b.click();
 const end=Date.now()+10000;
 while(Date.now()<end&&!stop){
  if(!visible(greet)&&!blocker()&&![...document.querySelectorAll('.zp-start-chat-greet-container')].some(visible))return true;
  if(otherBlocker(greet))return false;
  await sleep(200);
 }
 return false;
}
$('run').onclick=async()=>{if(running)return;if(!String($('include').value).trim()){log('请先填写目标岗位关键词，避免误投。');return;}if(!queue.length)scan();let exc;try{compile($('include').value);exc=compile($('exclude').value);compile($('company').value);}catch(e){log('规则错误：'+e.message);return;}const n=Math.max(1,Math.min(30,Math.floor(Number($('limit').value)||1)));$('limit').value=n;GM_setValue('jh_limit',n);const done=history();const jobs=queue.filter(x=>x.check.checked&&!done.has(x.key));if(!jobs.length){log('请先筛选并勾选岗位。');return;}if(!confirm('确认在 '+jobs.length+' 个已勾选候选中，最多成功投递 '+n+' 个？\n'+jobs.map(x=>x.title+' '+x.company).join('\n')+'\n仅自动关闭已确认的发送成功弹窗；其他弹窗或异常立即停止。'))return;running=true;stop=false;finish=false;approved=false;pending=[];waiting=false;log('──────── 新轮次 ────────');GM_setValue(runKey,true);log('本轮开始：选中候选 '+jobs.length+'，目标 '+n+'；新增岗位需再次确认。');let success=0,skipped=0,checked=0;const fields=['include','exclude','company','limit'];for(const id of fields)$(id).disabled=true;$('run').disabled=$('scan').disabled=true;let cursor=0,reason=''; const updateProgress=()=>{$('progress').textContent=`成功 ${success}/${n} · 检查 ${checked} · 跳过 ${skipped} · 发现 ${discovered} · 历史重复 ${duplicates} · 规则排除 ${rejected} · 待处理 ${Math.max(0,jobs.length-cursor)} · 待确认 ${pending.length}`;GM_setValue('jh_last_progress_v4',{success,target:n,checked,skipped,discovered,duplicates,rejected,waiting,time:Date.now()});};
let dirty=true;const observer=new MutationObserver(()=>{dirty=true;});observer.observe(document.body,{childList:true,subtree:true});
try{while(success<n&&!stop&&!finish){updateProgress();if(cursor>=jobs.length){waiting=true;approved=false;pending=[];$('list').replaceChildren();$('finish').disabled=false;log('当前候选已处理完毕（'+success+'/'+n+'）。请手动滚动或使用网站正常加载入口，选择新增岗位后点击确认继续；也可结束本轮。');dirty=true;while(!stop&&!finish&&!approved){if(blocker()){log('等待期间检测到弹窗或验证，停止。');stop=true;break;}if(dirty){dirty=false;const added=discover();if(added.length){pending.push(...added);$('more').disabled=false;log('发现 '+pending.length+' 个新增候选，等待确认。');}updateProgress();}await sleep(500);}waiting=false;$('more').disabled=$('finish').disabled=true;if(stop||finish)break;const next=pending.filter(j=>j.check.checked&&!history().has(j.key));jobs.push(...next);pending=[];if(!next.length)continue;log('已确认新增 '+next.length+' 个候选。');continue;}const j=jobs[cursor++];if(stop){log('停止原因：用户请求停止。');break;}if(blocker()){log('停止原因：检测到弹窗或验证界面，请手动核对。');break;}if(success>=n){log('停止原因：已达到目标。');break;}checked++;if(history().has(j.key)){skipped++;log('历史记录去重：'+j.title);continue;}if(!j.el.isConnected||!visible(j.el)){skipped++;log('岗位已变化，跳过：'+j.title);continue;}const prior=detail();const priorTitle=norm(detailTitle(prior));const active=selectedCard(j.el);j.sameTitle=!active&&priorTitle===norm(j.title);const target=titleNode(j.el);if(!target||!visible(target)){skipped++;log('未找到职位标题入口，跳过：'+j.title);continue;}j.el.scrollIntoView({block:'center'});log('打开岗位：'+j.title);if(!active||priorTitle!==norm(j.title)){await sleep(300);if(stop||blocker()||!target.isConnected){log('停止原因：点击标题前状态变化；停止='+stop+'，弹窗='+blocker()+'，标题仍连接='+target.isConnected);break;}target.click();}const box=await waitFor(()=>{const d=detail();return identity(d,j,j.sameTitle)?d:null;},10000);if(!box){log('无法确认岗位详情：'+j.title+'；当前详情：'+(detailTitle(detail())||'未识别')+'；目标卡片选中：'+(selectedCard(j.el)?'是':'否')+'；弹窗：'+(blocker()?'有':'无'));if(stop||blocker()){reason='页面异常或用户停止';break;}skipped++;log('单岗位身份未确认，跳过：'+j.title);continue;}if(j.company&&!norm(txt(box)).includes(norm(j.company))&&!selectedCard(j.el)){skipped++;log('无法核对公司名称，跳过：'+j.company);continue;}if(exc&&exc(txt(box))){skipped++;log('详情排除：'+j.title);continue;}const buttons=chatButtons(box);if(buttons.length!==1){log('沟通入口不明确，停止。匹配数量：'+buttons.length+'；详情：'+detailTitle(box));break;}const b=buttons[0];if(chatState(b)==='done'){remember(j);skipped++;j.check.checked=false;log('已沟通，跳过：'+j.title);continue;}if(chatState(b)!=='ready'){log('按钮不可用，停止。当前文字：'+txt(b));break;}if(stop||blocker()||detail()!==box||!identity(box,j,j.sameTitle)||chatButtons(box).length!==1||chatButtons(box)[0]!==b||chatState(b)!=='ready') {log('点击前页面状态变化，停止。');break;}b.click();log('已点击立即沟通，等待网页确认：'+j.title);const result=await confirmSent(j);if(result==='unknown'){log('未确认成功，可能已跳转或出现提示；停止并请手动核对。');break;}remember(j);success++;j.check.checked=false;log('网页确认消息已发送：'+j.title+'（'+success+'/'+n+'）');if(result!=='done'){if(!await closeSuccessDialog(result)){log('已记录成功，但未能安全关闭发送成功弹窗；请手动点击留在此页。');break;}log('已关闭发送成功弹窗，留在当前页。');}await sleep(1500);}}catch(e){log('异常停止：'+e.message);}finally{observer.disconnect();waiting=false;pending=[];$('more').disabled=$('finish').disabled=true;running=false;queue=[];$('list').replaceChildren();updateProgress();GM_setValue(runKey,false);for(const id of fields)$(id).disabled=false;$('run').disabled=$('scan').disabled=false;log('本轮结束'+(success>=n?'（达到目标）':finish?'（用户结束）':stop?'（已停止）':'（'+(reason||'异常或未确认状态，请核对前序日志')+'）')+'：候选总数 '+jobs.length+'，检查 '+checked+'，跳过 '+skipped+'，未处理 '+Math.max(0,jobs.length-cursor)+'，确认成功 '+success+' / '+n+'。');}};
})();
