import React,{useEffect,useState}from'react';
import{Link,Navigate,useNavigate,useParams,useSearchParams}from'react-router-dom';
import{ShieldCheck,GraduationCap,BookOpen,Lock,ArrowRight,CheckCircle,Search}from'lucide-react';
import{api}from'./api';
import{ROLE_INFO}from'./ui';

const ICON={student:GraduationCap,teacher:BookOpen,admin:Lock};
const ROLES=['student','teacher','admin'];

export function Landing(){
 return <main className="landing"><nav className="topnav"><b className="brand"><ShieldCheck/> SchoolTruth</b><div className="landing-actions"><Link className="btn" to="/public">Public transparency portal</Link></div></nav>
 <section className="hero"><div><span className="eyebrow">CIVIC TECHNOLOGY · EDUCATION TRANSPARENCY</span><h1>Verify before<br/><em>you trust.</em></h1><p>Compare reported school facilities and project funds with ground-level evidence. Choose your section to continue.</p><div className="trust"><ShieldCheck size={16}/> Evidence-led · Human-verified · Privacy-conscious</div></div>
 <div className="role-stack">
  <RoleCard role="student" desc="Sign up with your school, then submit observations and evidence." actions={[['Sign in','/login/student',true],['Create account','/signup/student']]}/>
  <RoleCard role="teacher" desc="Apply with your employee ID. The administrator verifies you before you can sign in." actions={[['Sign in','/login/teacher',true],['Apply for access','/signup/teacher']]}/>
  <RoleCard role="admin" desc="Fixed administrator access: verify teachers, review reports and investigate projects." actions={[['Admin sign in','/login/admin',true]]}/>
 </div></section>
 <footer>SchoolTruth · Odisha school fund and infrastructure transparency. Public indicators are evidence-based review leads, not findings of wrongdoing.</footer></main>
}
function RoleCard({role,desc,actions}){const I=ICON[role];return <div className="role-card"><div className="role-icon"><I/></div><div className="role-body"><b>{ROLE_INFO[role.toUpperCase()].label}</b><small>{desc}</small></div><div className="role-actions">{actions.map(([t,to,p])=><Link key={to} to={to} className={`btn${p?' primary':''}`}>{t}</Link>)}</div></div>}

function Tabs({role,mode}){return <div className="role-tabs" role="tablist">{ROLES.filter(r=>mode==='login'||r!=='admin').map(r=>{const I=ICON[r];return <Link key={r} role="tab" aria-selected={r===role} className={r===role?'active':''} to={`/${mode}/${r}`}><I size={16}/>{ROLE_INFO[r.toUpperCase()].label}</Link>})}</div>}

export function AuthPage({mode,onLogin}){
 const{role}=useParams();
 if(!ROLES.includes(role))return <Navigate to="/login/student" replace/>;
 if(mode==='signup'&&role==='admin')return <Navigate to="/login/admin" replace/>;
 return mode==='login'?<LoginForm key={role} role={role} onLogin={onLogin}/>:<SignupForm key={role} role={role}/>;
}

function LoginForm({role,onLogin}){
 const[email,setEmail]=useState(''),[password,setPassword]=useState(''),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 const nav=useNavigate(),[sp]=useSearchParams(),info=ROLE_INFO[role.toUpperCase()];
 async function submit(e){e.preventDefault();setBusy(true);setErr('');
  try{const d=await api('/auth/login',{method:'POST',body:JSON.stringify({email,password,role:role.toUpperCase()})});localStorage.setItem('st_token',d.token);onLogin(d.user);nav(`/${d.user.role.toLowerCase()}`,{replace:true})}
  catch(e){setErr(e.message)}finally{setBusy(false)}}
 return <div className="login-wrap"><form className="login-card" onSubmit={submit}><Link to="/" className="brand"><ShieldCheck/> SchoolTruth</Link><Tabs role={role} mode="login"/>
  <h2>{info.label} sign in</h2><p>{info.tagline}</p>
  {sp.get('registered')==='student'&&<div className="success">Account created. Sign in to continue.</div>}
  {sp.get('registered')==='teacher'&&<div className="success">Application submitted. You can sign in once the administrator verifies your account.</div>}
  {err&&<div className="error">{err}</div>}
  <label>Email<input value={email} onChange={e=>setEmail(e.target.value)} type="email" autoComplete="username" required/></label>
  <label>Password<input value={password} onChange={e=>setPassword(e.target.value)} type="password" autoComplete="current-password" required/></label>
  <button className="btn primary full" disabled={busy}>{busy?'Signing in…':`Sign in as ${info.label.toLowerCase()}`} {!busy&&<ArrowRight size={16}/>}</button>
  {role==='admin'?<div className="login-help">Administrator access is fixed and configured by the system owner. It cannot be created from this site.</div>
   :<div className="login-help">{role==='teacher'?'New teacher? ':'New student? '}<Link className="textlink" to={`/signup/${role}`}>{role==='teacher'?'Apply for a teacher account':'Create a student account'}</Link>{role==='teacher'&&' — the administrator must verify you first.'}</div>}
  <div className="login-foot"><Link className="textlink" to="/">← All sections</Link></div>
 </form></div>
}

function SchoolPicker({value,onPick}){
 const[q,setQ]=useState(''),[rows,setRows]=useState([]),[busy,setBusy]=useState(false);
 useEffect(()=>{if(value||q.trim().length<2){setRows([]);return}
  const t=setTimeout(()=>{setBusy(true);api(`/schools/lookup?q=${encodeURIComponent(q.trim())}`).then(setRows).catch(()=>setRows([])).finally(()=>setBusy(false))},250);return()=>clearTimeout(t)},[q,value]);
 if(value)return <div className="picked-school"><div><b>{value.name}</b><small>{value.district} · {value.block} · UDISE {value.udiseCode}</small></div><button type="button" className="btn" onClick={()=>{onPick(null);setQ('')}}>Change</button></div>;
 return <div className="school-picker"><div className="search-box"><Search size={15}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Search by school name, UDISE code or district…"/></div>
  {busy&&<small className="hint">Searching…</small>}
  {rows.length>0&&<ul className="pick-list">{rows.map(s=><li key={s.id}><button type="button" onClick={()=>onPick(s)}><b>{s.name}</b><small>{s.district} · {s.block} · UDISE {s.udiseCode}</small></button></li>)}</ul>}
  {!busy&&q.trim().length>=2&&rows.length===0&&<small className="hint">No matching school. If the register has not been imported yet, ask the administrator.</small>}</div>
}

function SignupForm({role}){
 const[f,setF]=useState({name:'',email:'',password:'',confirm:'',employeeId:''}),[school,setSchool]=useState(null),[err,setErr]=useState(''),[busy,setBusy]=useState(false);
 const nav=useNavigate(),info=ROLE_INFO[role.toUpperCase()],set=k=>e=>setF(x=>({...x,[k]:e.target.value}));
 async function submit(e){e.preventDefault();setErr('');
  if(!school)return setErr('Select your school from the search results');
  if(f.password!==f.confirm)return setErr('Passwords do not match');
  setBusy(true);
  try{await api('/auth/register',{method:'POST',body:JSON.stringify({name:f.name,email:f.email,password:f.password,role:role.toUpperCase(),schoolId:school.id,employeeId:f.employeeId})});nav(`/login/${role}?registered=${role}`,{replace:true})}
  catch(e){setErr(e.message)}finally{setBusy(false)}}
 return <div className="login-wrap"><form className="login-card wide" onSubmit={submit}><Link to="/" className="brand"><ShieldCheck/> SchoolTruth</Link><Tabs role={role} mode="signup"/>
  <h2>{role==='teacher'?'Teacher application':'Create student account'}</h2>
  <p>{role==='teacher'?'Your account will be reviewed and verified by the administrator before you can sign in.':'Use your school email if you have one. You can sign in straight away.'}</p>
  {role==='teacher'&&<div className="notice slim"><CheckCircle size={16}/><span><small>Verification is manual. Use your real employee / service ID so the administrator can confirm you.</small></span></div>}
  {err&&<div className="error">{err}</div>}
  <label>Full name<input value={f.name} onChange={set('name')} required minLength={2} autoComplete="name"/></label>
  <label>Email<input type="email" value={f.email} onChange={set('email')} required autoComplete="email"/></label>
  {role==='teacher'&&<label>Employee / service ID<input value={f.employeeId} onChange={set('employeeId')} required minLength={3}/></label>}
  <label>Your school<SchoolPicker value={school} onPick={setSchool}/></label>
  <div className="two-col"><label>Password<input type="password" value={f.password} onChange={set('password')} required minLength={10} autoComplete="new-password"/></label><label>Confirm password<input type="password" value={f.confirm} onChange={set('confirm')} required minLength={10} autoComplete="new-password"/></label></div>
  <p className="hint">At least 10 characters.</p>
  <button className="btn primary full" disabled={busy}>{busy?'Submitting…':role==='teacher'?'Submit for verification':'Create account'}</button>
  <div className="login-help">Already registered? <Link className="textlink" to={`/login/${role}`}>Sign in</Link></div>
 </form></div>
}
