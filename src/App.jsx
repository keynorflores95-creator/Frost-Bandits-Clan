import { useEffect, useMemo, useState } from 'react';
import { supabase } from './lib/supabase';

const PERMISSIONS = [
  ['events.view','Ver eventos publicados'],
  ['events.manage','Gestionar eventos'],
  ['announcements.view','Ver comunicados'],
  ['announcements.manage','Gestionar comunicados'],
  ['members.view','Ver miembros'],
  ['members.manage','Aprobar y gestionar miembros'],
  ['notifications.manage','Gestionar avisos'],
  ['ranks.manage','Administrar rangos'],
  ['settings.manage','Configurar plataforma'],
  ['audit.view','Ver historial'],
  ['analytics.view','Ver estadísticas']
];
const fmt = (value, options) => new Intl.DateTimeFormat('es-NI', options || {dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
const shortDate = value => fmt(value,{weekday:'short',day:'numeric',month:'short'});
const clockTime = value => fmt(value,{hour:'numeric',minute:'2-digit',hourCycle:'h12'});
const eventExpiry = event => new Date(event.ends_at || (new Date(event.starts_at).getTime()+3600000)).getTime();
const localDateTimeInput = value => {const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);};
const niceError = error => error?.message || 'Ocurrió un error inesperado. Inténtalo de nuevo.';
const AUTH_REDIRECT_URL = 'https://frost-bandits-clan-app.vercel.app';
const VAPID_PUBLIC_KEY = 'BBLvf8Z4H03fzT2F6Rh60lj5myLYIJzNTib99yTs-rzIW42x2BlYzwlJAcex3__nAu9DHlXmZAeQUsmGGiYIXdY';
function urlBase64ToUint8Array(value){const padding='='.repeat((4-value.length%4)%4);const base64=(value+padding).replace(/-/g,'+').replace(/_/g,'/');const raw=atob(base64);return Uint8Array.from([...raw].map(ch=>ch.charCodeAt(0)));}
function Snowfall(){
  const [flakes] = useState(()=>Array.from({length:34},(_,i)=>({id:i,left:(i*37)%100,size:3+(i*7)%7,duration:10+(i*11)%15,delay:-((i*5)%20),drift:((i*13)%70)-35,opacity:.25+((i*3)%7)/10})));
  return <div className="snowfall" aria-hidden="true">{flakes.map(f=><i key={f.id} style={{left:f.left+'%',width:f.size+'px',height:f.size+'px',opacity:f.opacity,animationDuration:f.duration+'s',animationDelay:f.delay+'s','--snow-drift':f.drift+'px'}}/>)}</div>;
}
function Logo({compact=false}){
  return <div className={'fbt-logo '+(compact?'compact':'')}><img src="/fbt-crest.svg?v=3" alt="Emblema oficial Frost Bandits Clan"/><span><b>FROST BANDITS</b><small>CLAN · FBT</small></span></div>;
}
function Icon({name}){
  const paths={
    home:'m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
    calendar:'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
    users:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m7-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm7-7a4 4 0 0 1 0 8m2 4a4 4 0 0 1 3 4v1',
    bell:'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0',
    settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-6v3m0 14v3m10-10h-3M5 12H2m17.1-7.1-2.1 2.1M7 17l-2.1 2.1m14.2 0L17 17M7 7 4.9 4.9',
    clock:'M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
    plus:'M12 5v14m-7-7h14',
    logout:'M10 17l5-5-5-5m5 5H3m9-9h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7',
    shield:'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z',
    snow:'M12 2v20M4 6l16 12M20 6 4 18M8 3l4 3 4-3M8 21l4-3 4 3M3 10l3-4-3-3M21 10l-3-4 3-3M3 14l3 4-3 3M21 14l-3 4 3 3'
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]||paths.snow}/></svg>;
}
function EventCard({event,onRsvp,canRsvp,busy,canManualNotify,onManualNotify,manualBusy}){
  const start = new Date(event.starts_at);
  const left = Math.max(0,start.getTime()-Date.now());
  const days = Math.floor(left/86400000);
  const hours = Math.floor((left%86400000)/3600000);
  const mins = Math.floor((left%3600000)/60000);
  const elapsed=Date.now()-start.getTime();
  const countdown = elapsed>3600000?'Finalizado':elapsed>0?'En curso':days?days+'d '+hours+'h':hours+'h '+mins+'m';
  const robloxPattern=/https?:\/\/(?:www\.)?roblox\.com\/[^\s<>"']+/i;
  const descriptionUrl=(event.description||'').match(robloxPattern)?.[0]?.replace(/[),.!?]+$/,'')||'';
  const locationUrl=(event.location||'').match(robloxPattern)?.[0]?.replace(/[),.!?]+$/,'')||'';
  const displayDescription=(event.description||'Actividad oficial de Frost Bandits Clan.').replace(robloxPattern,'').trim();
  const displayLocation=(event.location||'').replace(robloxPattern,'').trim();
  let robloxHref='';
  try{const parsed=new URL(event.roblox_url||descriptionUrl||locationUrl);if(parsed.protocol==='https:'&&/(^|\.)roblox\.com$/i.test(parsed.hostname))robloxHref=parsed.href;}catch{}
  return <article className="event-card">
    <div className="event-art">{event.image_url?<img src={event.image_url} alt={event.title}/>:<div className="art-placeholder"><Icon name="snow"/><b>FBT</b></div>}</div>
    <div className="event-detail"><span className="event-kicker">EVENTO OFICIAL · FBT</span><h3>{event.title}</h3><p>{displayDescription}</p>
      {displayLocation&&<small className="event-location">⌖ {displayLocation}</small>}
      <div className="event-meta"><span><Icon name="calendar"/>{shortDate(event.starts_at)}</span><span><Icon name="clock"/>{clockTime(event.starts_at)}</span></div>
      <div className="event-actions"><span className="countdown">{countdown}</span>{canRsvp&&<button className="small-outline" disabled={busy} onClick={()=>onRsvp(event)}>{busy?'Guardando…':'Me apunto'}</button>}</div>
      {(robloxHref||canManualNotify)&&<div className="event-links">
        {robloxHref&&<a className="small-outline event-roblox-link" href={robloxHref} target="_blank" rel="noopener noreferrer">Abrir Roblox ↗</a>}
        {canManualNotify&&<button type="button" className="small-outline event-notify-button" disabled={manualBusy} onClick={()=>onManualNotify(event)}><Icon name="bell"/>{manualBusy?'Enviando…':'Avisar a todos'}</button>}
      </div>}
    </div>
  </article>;
}
export default function App(){
  const [session,setSession]=useState(null);
  const [profile,setProfile]=useState(null);
  const [access,setAccess]=useState(null);
  const [events,setEvents]=useState([]);
  const [announcements,setAnnouncements]=useState([]);
  const [ranks,setRanks]=useState([]);
  const [brandMedia,setBrandMedia]=useState({logo_url:null,media_type:null});
  const [brandMediaFile,setBrandMediaFile]=useState(null);
  const [brandMediaPreview,setBrandMediaPreview]=useState('');
  const [members,setMembers]=useState([]);
  const [adminRoster,setAdminRoster]=useState([]);
  const [permissionRows,setPermissionRows]=useState({});
  const [page,setPage]=useState('home');
  const [mobileMenu,setMobileMenu]=useState(false);
  const [showLogin,setShowLogin]=useState(false);
  const [authMode,setAuthMode]=useState('login');
  const [recoveryMode,setRecoveryMode]=useState(false);
  const [newPassword,setNewPassword]=useState('');
  const [confirmPassword,setConfirmPassword]=useState('');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  const [invitePassword,setInvitePassword]=useState('');
  const [invitePasswordConfirm,setInvitePasswordConfirm]=useState('');
  const [displayName,setDisplayName]=useState('');
  const [username,setUsername]=useState(()=>new URLSearchParams(window.location.search).get('invite_username')||'');
  const [busy,setBusy]=useState(false);
  const [rsvpBusy,setRsvpBusy]=useState('');
  const [notice,setNotice]=useState('');
  const [error,setError]=useState('');
  const [cooldown,setCooldown]=useState(0);
  const [clock,setClock]=useState(new Date());
  const [installPrompt,setInstallPrompt]=useState(null);
  const [dataLoading,setDataLoading]=useState(true);
  const [dataError,setDataError]=useState('');
  const [eventTitle,setEventTitle]=useState('');
  const [eventDescription,setEventDescription]=useState('');
  const [eventDate,setEventDate]=useState('');
  const [eventLocation,setEventLocation]=useState('');
  const [eventRobloxUrl,setEventRobloxUrl]=useState('');
  const [manualEventBusy,setManualEventBusy]=useState('');
  const [eventImage,setEventImage]=useState('');
  const [eventImageFile,setEventImageFile]=useState(null);
  const [eventImagePreview,setEventImagePreview]=useState('');
  const [editingEvent,setEditingEvent]=useState(null);
  const [announcementTitle,setAnnouncementTitle]=useState('');
  const [announcementBody,setAnnouncementBody]=useState('');
  const [announcementAudience,setAnnouncementAudience]=useState('all');
  const [notificationTitle,setNotificationTitle]=useState('Aviso de Frost Bandits Clan');
  const [notificationBody,setNotificationBody]=useState('');
  const [notificationAudience,setNotificationAudience]=useState('all');
  const [pushBusy,setPushBusy]=useState(false);
  const [pushStatus,setPushStatus]=useState('');
  const [pushRegistered,setPushRegistered]=useState(false);
  const [inviteEmail,setInviteEmail]=useState('');
  const [inviteLink,setInviteLink]=useState('');
  const [loadingMembers,setLoadingMembers]=useState(false);
  const [loadingAdmins,setLoadingAdmins]=useState(false);
  const [inviteToken]=useState(()=>new URLSearchParams(window.location.search).get('invite')||'');
  const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||'America/Managua';

  const permissionSet=useMemo(()=>new Set(access?.permissions||[]),[access]);
  const isActive=access?.status==='active';
  const isOwner=access?.role==='OWNER';
  const isAdmin=isActive&&(isOwner||access?.role==='ADM');
  const can=key=>isActive&&(isOwner||permissionSet.has(key));
  const publishedEvents=useMemo(()=>events.filter(e=>e.status==='published').sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at)),[events]);
  const upcoming=useMemo(()=>publishedEvents.filter(e=>eventExpiry(e)>Date.now()),[publishedEvents,clock]);
  const pastEvents=useMemo(()=>publishedEvents.filter(e=>eventExpiry(e)<=Date.now()).sort((a,b)=>new Date(b.starts_at)-new Date(a.starts_at)),[publishedEvents,clock]);

  async function loadAccount(user){
    if(!user||!supabase){setProfile(null);setAccess(null);return null;}
    const [p,a]=await Promise.all([
      supabase.from('fbt_profiles').select('*').eq('user_id',user.id).maybeSingle(),
      supabase.rpc('fbt_my_access')
    ]);
    if(p.error){setError('No se pudo cargar tu perfil: '+niceError(p.error));}
    if(a.error){setError('No se pudieron cargar tus permisos: '+niceError(a.error));setProfile(p.data||null);setAccess(null);return null;}
    setProfile(p.data||null);
    setAccess(a.data||null);
    return a.data||null;
  }
  async function loadPublicData(){
    if(!supabase)return;
    setDataLoading(true);setDataError('');
    const [e,a,r,b]=await Promise.all([
      supabase.from('fbt_events').select('*').eq('status','published').order('starts_at',{ascending:true}),
      supabase.from('fbt_announcements').select('*').eq('is_published',true).eq('audience','all').order('created_at',{ascending:false}).limit(4),
      supabase.from('fbt_ranks').select('*').order('sort_order'),
      supabase.from('fbt_settings').select('setting_value').eq('setting_key','brand').eq('is_public',true).maybeSingle()
    ]);
    if(e.error)setDataError(e.error.message);else setEvents(e.data||[]);
    if(!a.error)setAnnouncements(a.data||[]);
    if(!r.error)setRanks(r.data||[]);
    if(!b.error)setBrandMedia({logo_url:b.data?.setting_value?.logo_url||null,media_type:b.data?.setting_value?.media_type||null});
    setDataLoading(false);
  }
  async function loadManagedEvents(){
    if(!can('events.manage')){setDataError('Tu sesión todavía no reconoce el permiso para administrar eventos. Pulsa ADMIN para actualizar los permisos.');return;}
    const now=new Date().toISOString();
    const oneHourAgo=new Date(Date.now()-3600000).toISOString();
    const {data,error}=await supabase.from('fbt_events').select('*').neq('status','cancelled').or(`ends_at.gt.${now},and(ends_at.is.null,starts_at.gt.${oneHourAgo})`).order('starts_at',{ascending:false});
    if(error)setDataError('No se pudieron cargar los eventos: '+niceError(error));else{setEvents(data||[]);setDataError('');}
  }
  async function loadMembers(){
    if(!can('members.view'))return;
    setLoadingMembers(true);
    const {data,error}=await supabase.from('fbt_profiles').select('user_id,display_name,username,role_key,rank_key,member_status,joined_at').order('joined_at',{ascending:false});
    if(error)setError(error.message);else setMembers(data||[]);
    setLoadingMembers(false);
  }
  async function loadAdmins(){
    if(!can('admins.manage'))return;
    setLoadingAdmins(true);
    const {data,error}=await supabase.rpc('fbt_list_admin_roster');
    if(error)setError(error.message);else{
      const rows=data||[];setAdminRoster(rows);
      const perms={};
      await Promise.all(rows.filter(row=>row.role_key==='ADM').map(async row=>{
        const result=await supabase.rpc('fbt_admin_permission_overrides',{p_user_id:row.user_id});
        if(!result.error)perms[row.user_id]=result.data||[];
      }));
      setPermissionRows(perms);
    }
    setLoadingAdmins(false);
  }
  async function loadAll(){
    await loadPublicData();
    if(session?.user)await loadAccount(session.user);
  }
  useEffect(()=>{
    let active=true;
    const init=async()=>{
      const url=new URL(window.location.href);
      const hash=new URLSearchParams(url.hash.replace(/^#/,''));
      const authCode=url.searchParams.get('code');
      if(authCode){
        const {data,error}=await supabase.auth.exchangeCodeForSession(authCode);
        if(error){setError('No se pudo validar el enlace: '+niceError(error));}
        else if(data.session&&url.searchParams.get('flow')==='recovery'){setRecoveryMode(true);setShowLogin(true);setNotice('Enlace de recuperación validado. Ahora crea tu nueva contraseña.');}
        url.searchParams.delete('code');
        window.history.replaceState({},document.title,url.pathname+url.search+url.hash);
      }
      const {data:{session:current}}=await supabase.auth.getSession();
      if(!active)return;
      if(hash.get('type')==='recovery'&&current){setRecoveryMode(true);setShowLogin(true);setNotice('Enlace de recuperación validado. Crea tu nueva contraseña.');}
      setSession(current);
      if(current?.user){setEmail(current.user.email||'');await loadAccount(current.user);}
    };
    init().catch(e=>setError(niceError(e)));
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,next)=>{
      if(event==='PASSWORD_RECOVERY'){setRecoveryMode(true);setShowLogin(true);setAuthMode('login');setError('');setNotice('Enlace verificado. Crea tu nueva contraseña.');}
      setSession(next);
      if(next?.user){setEmail(next.user.email||'');loadAccount(next.user).catch(e=>setError(niceError(e)));}
      else{setProfile(null);setAccess(null);setPage('home');}
    });
    return()=>{active=false;subscription.unsubscribe();};
  },[]);
  useEffect(()=>{loadPublicData()},[]);
  useEffect(()=>{const id=setInterval(()=>setClock(new Date()),1000);return()=>clearInterval(id)},[]);
  useEffect(()=>{if(cooldown<=0)return;const id=setInterval(()=>setCooldown(v=>Math.max(0,v-1)),1000);return()=>clearInterval(id)},[cooldown]);
  useEffect(()=>{
    if(!brandMediaFile){setBrandMediaPreview('');return;}
    const previewUrl=URL.createObjectURL(brandMediaFile);
    setBrandMediaPreview(previewUrl);
    return()=>URL.revokeObjectURL(previewUrl);
  },[brandMediaFile]);
  useEffect(()=>{
    if(!eventImageFile){setEventImagePreview('');return;}
    const previewUrl=URL.createObjectURL(eventImageFile);
    setEventImagePreview(previewUrl);
    return()=>URL.revokeObjectURL(previewUrl);
  },[eventImageFile]);
  useEffect(()=>{
    if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
    const handler=e=>{e.preventDefault();setInstallPrompt(e)};
    window.addEventListener('beforeinstallprompt',handler);
    return()=>window.removeEventListener('beforeinstallprompt',handler);
  },[]);
  useEffect(()=>{
    if(inviteToken){setShowLogin(true);setAuthMode('login');}
  },[inviteToken]);
  useEffect(()=>{if(page==='members-admin')loadMembers()},[page,access]);
  useEffect(()=>{if(page==='admins-admin')loadAdmins()},[page,access]);
  useEffect(()=>{if(page==='events-admin')loadManagedEvents()},[page,access]);
  useEffect(()=>{if(page==='home'||page==='events'||page==='calendar')loadPublicData()},[page,session]);
  useEffect(()=>{
    let cancelled=false;
    const verifyPushRegistration=async()=>{
      setPushRegistered(false);
      const userId=session?.user?.id;
      if(!userId||!isActive||!('serviceWorker' in navigator)||!('Notification' in window)||Notification.permission!=='granted')return;
      try{
        const registration=await navigator.serviceWorker.ready;
        const subscription=await registration.pushManager.getSubscription();
        if(!subscription||cancelled)return;
        const {data,error}=await supabase.from('fbt_push_subscriptions').select('endpoint').eq('user_id',userId).eq('endpoint',subscription.endpoint).maybeSingle();
        if(!cancelled)setPushRegistered(!error&&!!data);
      }catch{if(!cancelled)setPushRegistered(false);}
    };
    verifyPushRegistration();
    return()=>{cancelled=true;};
  },[session?.user?.id,isActive]);

  async function submitAuth(e){
    e.preventDefault();if(cooldown>0)return;
    setBusy(true);setError('');setNotice('');
    try{
      if(inviteToken){
        const targetEmail=email.trim().toLowerCase();
        const targetUsername=username.trim().toLowerCase();
        if(invitePassword.length<8)throw new Error('Crea una contraseña de al menos 8 caracteres para tu cuenta ADM.');
        if(invitePassword!==invitePasswordConfirm)throw new Error('Las contraseñas no coinciden.');
        if(!/^[a-z0-9_]{3,24}$/.test(targetUsername))throw new Error('El nombre de usuario debe tener entre 3 y 24 caracteres: letras, números o guion bajo.');
        if(!targetEmail)throw new Error('Escribe el correo al que fue enviada la invitación.');
        if(session?.user && session.user.email?.toLowerCase()!==targetEmail){
          throw new Error('Hay otra cuenta iniciada en este dispositivo. Cierra esa sesión primero para no mezclar tu cuenta OWNER con la invitación ADM.');
        }
        const {data:inviteAccess,error:accessError}=await supabase.functions.invoke('fbt-admin-invite-login',{
          body:{token:inviteToken,email:targetEmail,username:targetUsername,password:invitePassword}
        });
        if(accessError)throw new Error(accessError.message||'No se pudo preparar el acceso ADM.');
        if(inviteAccess?.error)throw new Error(inviteAccess.error);
        if(!inviteAccess?.token_hash)throw new Error('No se recibió el acceso seguro. Inténtalo nuevamente.');
        const {data:verified,error:verifyError}=await supabase.auth.verifyOtp({
          token_hash:inviteAccess.token_hash,
          type:'magiclink'
        });
        if(verifyError)throw verifyError;
        const activeUser=verified?.user||verified?.session?.user;
        if(!activeUser)throw new Error('No se pudo iniciar la sesión ADM.');
        const {error:acceptError}=await supabase.rpc('fbt_accept_admin_invite_with_username',{
          p_token:inviteToken,p_username:targetUsername
        });
        if(acceptError)throw acceptError;
        setSession(verified.session);
        setEmail(targetEmail);
        setNotice('¡Bienvenido, '+targetUsername+'! Tu acceso ADM está activo. Ya puedes crear y editar eventos.');
        setShowLogin(false);
        window.history.replaceState({},'',window.location.pathname);
        setUsername('');setInvitePassword('');setInvitePasswordConfirm('');
        await loadAccount(activeUser);
        setPage('admin');
      }else if(authMode==='signup'){
        const {data,error}=await supabase.auth.signUp({email:email.trim().toLowerCase(),password,options:{data:{full_name:displayName},emailRedirectTo:AUTH_REDIRECT_URL}});
        if(error)throw error;
        setNotice(data.session?'Cuenta creada. Revisando permisos…':'Registro recibido. Confirma tu correo para activar tu cuenta. Las cuentas nuevas esperan aprobación del OWNER.');
      }else{
        const {error}=await supabase.auth.signInWithPassword({email,password});
        if(error)throw error;
        setShowLogin(false);setPassword('');
        const {data:{user}}=await supabase.auth.getUser();
        if(user){const fresh=await loadAccount(user);if(fresh?.status==='active'&&['ADM','OWNER'].includes(fresh.role))setPage('admin');}
      }
    }catch(err){
      const message=String(err?.message||'');
      const wait=message.match(/after\s+(\d+)\s+seconds?/i);
      if(inviteToken && /email rate limit exceeded|over_email_send_rate_limit|rate limit/i.test(message)){
        setCooldown(0);
        setError('El acceso ADM ahora no depende del envío de correos. Recarga la invitación e inténtalo nuevamente.');
      }else if(wait){const seconds=Number(wait[1]);setCooldown(seconds);setError('Supabase limitó temporalmente las solicitudes. Espera '+seconds+' segundos antes de volver a intentarlo.');}
      else if(/already registered|user already exists/i.test(message))setError('Este correo ya tiene una cuenta. Usa el mismo enlace privado de invitación y el correo autorizado.');
      else setError(message||'No se pudo completar la solicitud.');
    }finally{setBusy(false);}
  }
  async function requestPasswordReset(){
    const targetEmail=email.trim();
    if(!targetEmail){setError('Escribe primero el correo de tu cuenta FBT.');return;}
    if(!supabase){setError('La conexión de autenticación no está configurada. Avisa al administrador.');return;}
    setBusy(true);setError('');setNotice('');
    try{
      const {error}=await supabase.auth.resetPasswordForEmail(targetEmail,{redirectTo:`${AUTH_REDIRECT_URL}/?flow=recovery`});
      if(error)throw error;
      setNotice('Solicitud enviada. Revisa la bandeja de entrada y SPAM de '+targetEmail+'. Si no llega en unos minutos, revisaremos la configuración de correo de Supabase.');
    }catch(err){
      const message=String(err?.message||'');
      if(/over_email_send_rate_limit|email rate limit exceeded|rate limit|too many requests/i.test(message)){
        setCooldown(60);
        setError('Supabase bloqueó temporalmente el envío de correos (límite 429). No pulses otra vez todavía; espera al menos 60 segundos y vuelve a solicitarlo una sola vez.');
      }else if(/redirect|url.*allowed|not allowed/i.test(message))setError('Supabase rechazó la dirección de retorno. Debe estar permitida esta URL: '+AUTH_REDIRECT_URL);
      else setError('No se pudo enviar la recuperación: '+(message||'error desconocido'));
    }finally{setBusy(false);}
  }
  async function saveNewPassword(e){
    e.preventDefault();
    if(!supabase){setError('No hay conexión con el servicio de autenticación.');return;}
    if(newPassword.length<8){setError('La contraseña debe tener al menos 8 caracteres.');return;}
    if(newPassword!==confirmPassword){setError('Las contraseñas no coinciden.');return;}
    setBusy(true);setError('');setNotice('');
    try{
      const {error}=await supabase.auth.updateUser({password:newPassword});
      if(error)throw error;
      setPassword('');setNewPassword('');setConfirmPassword('');setRecoveryMode(false);setShowLogin(false);setNotice('Contraseña actualizada correctamente. Ya puedes iniciar sesión en FBT.');
      window.history.replaceState({},document.title,window.location.pathname);
    }catch(err){setError('No se pudo actualizar la contraseña: '+niceError(err));}
    finally{setBusy(false);}
  }
  async function logout(){
    await supabase.auth.signOut();setPage('home');setShowLogin(false);setNotice('Sesión cerrada.');
  }
  async function installApp(){
    const ua=navigator.userAgent||'';
    const isIOS=/iphone|ipad|ipod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    const isStandalone=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true;
    if(isIOS&&!isStandalone){
      setNotice('IMPORTANTE: si Safari muestra «Nav. privada», cambia primero a una pestaña normal. Abre FBT en Safari normal, toca el botón Compartir (cuadrado con flecha hacia arriba), desliza el menú y elige «Añadir a pantalla de inicio». Confirma «Añadir» y abre FBT desde el nuevo icono. No uses el menú de pestañas ni mantengas pulsado el botón.');
      return;
    }
    if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;setInstallPrompt(null);return;}
    if(isIOS){setNotice('FBT ya está instalada. Ábrela desde el icono de la pantalla de inicio.');return;}
    setNotice('Abre el menú del navegador y selecciona «Instalar aplicación» o «Añadir a pantalla de inicio».');
  }
  async function openAdmin(){
    setError('');setNotice('');
    const {data:{session:latestSession},error:sessionError}=await supabase.auth.getSession();
    if(sessionError){setError('No se pudo comprobar tu sesión: '+niceError(sessionError));return;}
    if(!latestSession?.user){setShowLogin(true);setAuthMode('login');return;}
    setSession(latestSession);
    const freshAccess=await loadAccount(latestSession.user);
    const allowed=freshAccess?.status==='active'&&(freshAccess?.role==='OWNER'||freshAccess?.role==='ADM');
    if(allowed){setPage(page==='admin'?'home':'admin');setMobileMenu(false);return;}
    setNotice(freshAccess?.status==='pending'?'Tu cuenta está pendiente de aprobación del OWNER.':freshAccess?.status==='suspended'?'Tu cuenta está suspendida.':'No se detectaron permisos administrativos. Cierra sesión y vuelve a entrar si acabas de recibir un cambio de rol.');
  }
  function navigate(next){
    if(next==='admin'&&!isAdmin){openAdmin();return;}
    setPage(next);setMobileMenu(false);setNotice('');setError('');
  }
  async function rsvp(event){
    if(!session?.user||!isActive){setShowLogin(true);setAuthMode('login');return;}
    setRsvpBusy(event.id);
    const {error}=await supabase.from('fbt_event_rsvps').upsert({event_id:event.id,user_id:session.user.id,response:'going'},{onConflict:'event_id,user_id'});
    if(error)setError(error.message);else setNotice('¡Listo! Quedaste anotado para '+event.title+'.');
    setRsvpBusy('');
  }
  function startEdit(event){
    setEditingEvent(event);setEventTitle(event.title);setEventDescription(event.description||'');
    setEventDate(localDateTimeInput(event.starts_at));setEventLocation(event.location||'');setEventRobloxUrl(event.roblox_url||'');setEventImage(event.image_url||'');setEventImageFile(null);setPage('events-admin');
  }
  function clearEventForm(){
    setEditingEvent(null);setEventTitle('');setEventDescription('');setEventDate('');setEventLocation('');setEventRobloxUrl('');setEventImage('');setEventImageFile(null);
  }

  async function saveBrandMedia(e){
    e.preventDefault();
    if(!isOwner){setError('Solo el OWNER puede cambiar el emblema principal.');return;}
    if(!brandMediaFile){setError('Selecciona primero una imagen o un video desde tu galería.');return;}
    setBusy(true);setError('');setNotice('');
    try{
      const file=brandMediaFile,mime=file.type||'';
      const isImage=['image/jpeg','image/png','image/webp','image/gif','image/avif'].includes(mime);
      const isVideo=['video/mp4','video/webm','video/quicktime'].includes(mime);
      if(!isImage&&!isVideo)throw new Error('Formato no compatible. Usa JPG, PNG, WEBP, GIF, AVIF, MP4, WEBM o MOV.');
      if(file.size>50*1024*1024)throw new Error('El archivo no puede superar 50 MB.');
      const ext=(file.name.split('.').pop()||'media').toLowerCase().replace(/[^a-z0-9]/g,'');
      const path='owner/'+crypto.randomUUID()+'.'+ext;
      const {data:uploaded,error:uploadError}=await supabase.storage.from('fbt-brand-media').upload(path,file,{cacheControl:'3600',upsert:false,contentType:mime});
      if(uploadError)throw new Error('No se pudo subir el archivo: '+niceError(uploadError));
      const {data:{publicUrl}}=supabase.storage.from('fbt-brand-media').getPublicUrl(uploaded.path);
      const {data:brandRow,error:readError}=await supabase.from('fbt_settings').select('setting_value').eq('setting_key','brand').single();
      if(readError)throw readError;
      const nextValue={...(brandRow.setting_value||{}),logo_url:publicUrl,media_type:isVideo?'video':'image'};
      const {error:updateError}=await supabase.from('fbt_settings').update({setting_value:nextValue,updated_by:session.user.id}).eq('setting_key','brand');
      if(updateError)throw updateError;
      setBrandMedia({logo_url:publicUrl,media_type:isVideo?'video':'image'});setBrandMediaFile(null);
      setNotice('Emblema principal actualizado correctamente.');
    }catch(err){setError(niceError(err));}finally{setBusy(false);}
  }
  async function resetBrandMedia(){
    if(!isOwner)return;
    setBusy(true);setError('');setNotice('');
    try{
      const {data:brandRow,error:readError}=await supabase.from('fbt_settings').select('setting_value').eq('setting_key','brand').single();
      if(readError)throw readError;
      const nextValue={...(brandRow.setting_value||{}),logo_url:null,media_type:null};
      const {error:updateError}=await supabase.from('fbt_settings').update({setting_value:nextValue,updated_by:session.user.id}).eq('setting_key','brand');
      if(updateError)throw updateError;
      setBrandMedia({logo_url:null,media_type:null});setBrandMediaFile(null);setNotice('Se restauró el emblema predeterminado de FBT.');
    }catch(err){setError(niceError(err));}finally{setBusy(false);}
  }
  async function saveEvent(e){
    e.preventDefault();
    if(!can('events.manage'))return;
    const parsedStart=new Date(eventDate);
    if(!eventDate||Number.isNaN(parsedStart.getTime())){setError('Selecciona una fecha y hora válidas para el evento.');return;}
    setBusy(true);setError('');setNotice('');
    try{
      let finalImageUrl=eventImage.trim()||null;
      if(eventImageFile){
        const ext=(eventImageFile.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
        const mimeByExt={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',avif:'image/avif',heic:'image/heic',heif:'image/heif'};
        const contentType=eventImageFile.type||mimeByExt[ext];
        if(!contentType||!contentType.startsWith('image/')||!mimeByExt[ext])throw new Error('Selecciona una imagen compatible (JPG, PNG, WEBP, GIF, AVIF o HEIC).');
        if(eventImageFile.size>10*1024*1024)throw new Error('La imagen no puede superar 10 MB.');
        const path=session.user.id+'/'+crypto.randomUUID()+'.'+ext;
        const {data:uploaded,error:uploadError}=await supabase.storage.from('fbt-event-images').upload(path,eventImageFile,{cacheControl:'3600',upsert:false,contentType});
        if(uploadError)throw new Error('No se pudo subir la imagen: '+niceError(uploadError));
        const {data:{publicUrl}}=supabase.storage.from('fbt-event-images').getPublicUrl(uploaded.path);
        finalImageUrl=publicUrl;
      }
      const parsedRobloxUrl=eventRobloxUrl.trim();
      if(parsedRobloxUrl){const u=new URL(parsedRobloxUrl);if(u.protocol!=='https:'||!/(^|\.)roblox\.com$/i.test(u.hostname))throw new Error('El enlace debe ser una URL HTTPS válida de roblox.com.');}
      const payload={title:eventTitle.trim(),description:eventDescription.trim(),starts_at:parsedStart.toISOString(),timezone,location:eventLocation.trim()||null,roblox_url:parsedRobloxUrl||null,image_url:finalImageUrl,status:'published',updated_by:session.user.id};
      const result=editingEvent
        ?await supabase.from('fbt_events').update(payload).eq('id',editingEvent.id)
        :await supabase.from('fbt_events').insert({...payload,created_by:session.user.id});
      if(result.error)throw result.error;
      setNotice(editingEvent?'Evento actualizado.':'Evento publicado.');
      clearEventForm();
      await loadManagedEvents();
      await loadPublicData();
    }catch(err){setError(niceError(err));}
    finally{setBusy(false);}
  }
  async function cancelEvent(event){
    if(!can('events.manage'))return;
    if(!window.confirm('¿Cancelar el evento «'+event.title+'»?'))return;
    const {error}=await supabase.from('fbt_events').update({status:'cancelled',updated_by:session.user.id}).eq('id',event.id);
    if(error)setError(error.message);else{setNotice('Evento cancelado.');await loadManagedEvents();}
  }
  async function saveAnnouncement(e){
    e.preventDefault();if(!can('announcements.manage'))return;
    setBusy(true);setError('');
    const {error}=await supabase.from('fbt_announcements').insert({title:announcementTitle.trim(),body:announcementBody.trim(),audience:announcementAudience,is_published:true,published_at:new Date().toISOString(),created_by:session.user.id});
    setBusy(false);
    if(error)setError(error.message);else{setAnnouncementTitle('');setAnnouncementBody('');setNotice('Comunicado publicado.');await loadPublicData();}
  }
  async function changeMember(userId,key,value){
    const rpc=key==='role_key'?'fbt_set_member_role':key==='rank_key'?'fbt_set_member_rank':'fbt_set_member_status';
    const params=key==='role_key'?{p_user_id:userId,p_role_key:value}:key==='rank_key'?{p_user_id:userId,p_rank_key:value}:{p_user_id:userId,p_status:value};
    const {error}=await supabase.rpc(rpc,params);
    if(error)setError(error.message);else{setNotice('Datos del integrante actualizados.');await loadMembers();}
  }
  async function deleteMember(member){
    if(!isOwner){setError('Solo el OWNER puede eliminar cuentas.');return;}
    if(!member?.user_id||member.role_key==='OWNER'||member.user_id===session?.user?.id)return;
    const label=member.display_name||member.username||'este miembro';
    if(!window.confirm('¿Eliminar definitivamente la cuenta de '+label+'? Se quitará su acceso FBT y sus datos asociados de miembro. Esta acción no se puede deshacer.'))return;
    setBusy(true);setError('');setNotice('');
    try{
      const {data,error}=await supabase.rpc('fbt_delete_member',{p_user_id:member.user_id});
      if(error)throw new Error(error.message||'No se pudo eliminar la cuenta.');
      if(data?.success!==true)throw new Error('El servidor no confirmó la eliminación. Actualiza la lista e inténtalo de nuevo.');
      setMembers(current=>current.filter(item=>item.user_id!==member.user_id));
      setAdminRoster(current=>current.filter(item=>item.user_id!==member.user_id));
      setNotice('Cuenta de '+label+' eliminada correctamente.');
      await loadMembers();
      if(page==='admins-admin')await loadAdmins();
    }catch(err){setError(niceError(err));}
    finally{setBusy(false);}
  }
  async function sendInternalNotice(e){
    e.preventDefault();
    if(!isOwner){setError('Solo el OWNER puede activar y enviar notificaciones manuales.');return;}
    if(!notificationTitle.trim()||!notificationBody.trim()){setError('Escribe el título y el mensaje del aviso.');return;}
    setBusy(true);setError('');setNotice('');
    try{
      const {data,error}=await supabase.functions.invoke('fbt-push-notifications',{body:{mode:'manual',title:notificationTitle.trim(),message:notificationBody.trim(),audience:notificationAudience}});
      if(error)throw new Error(error.message||'No se pudo enviar el aviso.');
      if(data?.error)throw new Error(data.error);
      setNotificationBody('');
      setNotice('Notificación enviada a '+data.recipients+' cuentas activas. Push entregadas: '+data.pushSent+' dispositivos'+(data.pushFailed?' · fallidas: '+data.pushFailed:'')+'.');
    }catch(err){setError(niceError(err));}
    finally{setBusy(false);}
  }
  async function sendEventNotice(event){
    if(!isAdmin){setError('Solo el OWNER y los ADMs activos pueden enviar avisos manuales.');return;}
    if(manualEventBusy)return;
    if(!window.confirm('¿Enviar ahora una notificación sobre «'+event.title+'» a todos los miembros activos?'))return;
    setManualEventBusy(event.id);setError('');setNotice('');
    try{
      const {data,error}=await supabase.functions.invoke('fbt-push-notifications',{body:{mode:'manual_event',event_id:event.id}});
      if(error)throw new Error(error.message||'No se pudo enviar el aviso.');
      if(data?.error)throw new Error(data.error);
      setNotice('Aviso de «'+data.event+'» enviado a '+data.recipients+' cuentas activas. Push enviadas: '+data.pushSent+' dispositivos'+(data.pushFailed?' · fallidas: '+data.pushFailed:'')+'.');
    }catch(err){setError(niceError(err));}
    finally{setManualEventBusy('');}
  }
  async function sendNearestEventNotice(){
    if(!isOwner){setError('Solo el OWNER puede enviar notificaciones manuales.');return;}
    if(!window.confirm('¿Enviar ahora una notificación manual a todos los dispositivos suscritos sobre el próximo evento?'))return;
    setBusy(true);setError('');setNotice('');
    try{
      const {data,error}=await supabase.functions.invoke('fbt-push-notifications',{body:{mode:'manual_event'}});
      if(error)throw new Error(error.message||'No se pudo enviar el aviso manual.');
      if(data?.error)throw new Error(data.error);
      setNotice('Aviso manual enviado sobre «'+data.event+'». Cuentas: '+data.recipients+' · dispositivos notificados: '+data.pushSent+(data.pushFailed?' · fallidos: '+data.pushFailed:'')+'.');
    }catch(err){setError(niceError(err));}
    finally{setBusy(false);}
  }
  async function enablePushNotifications(){
    if(!session?.user||!isActive){setError('Inicia sesión con una cuenta activa para registrar este dispositivo.');return;}
    const ua=navigator.userAgent||'';
    const isIOS=/iphone|ipad|ipod/i.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    const isStandalone=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true;
    if(isIOS&&!isStandalone){setPushStatus('En iPhone primero instala FBT desde Safari: Compartir → Añadir a pantalla de inicio. Abre el icono instalado y vuelve aquí para activar las notificaciones.');return;}
    const iosVersion=ua.match(/OS (\d+)[_.](\d+)/i);
    if(isIOS&&iosVersion&&(Number(iosVersion[1])<16||(Number(iosVersion[1])===16&&Number(iosVersion[2])<4))){setPushStatus('Las notificaciones web en iPhone requieren iOS 16.4 o posterior. Actualiza iOS y abre FBT desde la pantalla de inicio.');return;}
    if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window)){
      setPushStatus('Este navegador no permite notificaciones push aquí. En iPhone, instala FBT desde Safari con «Añadir a pantalla de inicio» y abre la aplicación instalada.');return;
    }
    setPushBusy(true);setPushStatus('');setError('');
    try{
      const permission=await Notification.requestPermission();
      if(permission!=='granted')throw new Error('No se concedió permiso para mostrar notificaciones. Actívalo en los ajustes del navegador.');
      const registration=await navigator.serviceWorker.ready;
      let subscription=await registration.pushManager.getSubscription();
      if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(VAPID_PUBLIC_KEY)});
      const value=subscription.toJSON();
      if(!value.endpoint||!value.keys?.p256dh||!value.keys?.auth)throw new Error('El navegador no devolvió las claves necesarias para registrar el dispositivo.');
      const {error:subError}=await supabase.from('fbt_push_subscriptions').upsert({user_id:session.user.id,endpoint:value.endpoint,p256dh_key:value.keys.p256dh,auth_key:value.keys.auth,user_agent:navigator.userAgent,timezone},{onConflict:'endpoint'});
      if(subError)throw subError;
      const {error:prefError}=await supabase.from('fbt_notification_preferences').upsert({user_id:session.user.id,push_enabled:true,timezone},{onConflict:'user_id'});
      if(prefError)throw prefError;
      setPushRegistered(true);setPushStatus('');
    }catch(err){setPushStatus(niceError(err));}
    finally{setPushBusy(false);}
  }
  async function createInvite(e){
    e.preventDefault();if(!can('admins.manage'))return;
    setBusy(true);setError('');setInviteLink('');
    const {data,error}=await supabase.rpc('fbt_create_admin_invite',{p_invited_email:inviteEmail.trim().toLowerCase(),p_expires_in_hours:72});
    setBusy(false);
    if(error){setError(error.message);return;}
    setInviteLink(AUTH_REDIRECT_URL+'/?invite='+encodeURIComponent(data.token));setInviteEmail('');
  }
  async function changePermission(userId,key,enabled){
    const {error}=await supabase.rpc('fbt_set_user_permission',{p_user_id:userId,p_permission_key:key,p_enabled:enabled});
    if(error)setError(error.message);else{setNotice('Permiso actualizado.');await loadAdmins();}
  }

  const uaForInstall=navigator.userAgent||'';
  const isIOSDevice=/iphone|ipad|ipod/i.test(uaForInstall)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const isStandaloneApp=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true;

  const adminCards=[
    ['events-admin','Eventos','Crea, edita y organiza la agenda.','events.manage','calendar'],
    ['announcements-admin','Comunicados','Publica avisos para el clan.','announcements.manage','bell'],
    ['members-admin','Miembros','Aprueba cuentas, gestiona rangos y estado.','members.view','users'],
    ['admins-admin','Equipo ADM','Invita administradores y configura permisos.','admins.manage','shield'],
    ['notifications-admin','Notificaciones','Envía avisos internos a los miembros.','notifications.manage','bell']
  ].filter(item=>can(item[3]));
  if(isOwner)adminCards.push(['brand-admin','Emblema principal','Cambia el logo por una imagen o video desde tu galería.','owner.only','snow']);
  const mainNav=[['home','Inicio','home'],['events','Eventos','calendar'],['calendar','Calendario','calendar']];
  return <div className="app-shell">
    <Snowfall/>
    <header className="mobile-top">
      <button className="menu-button" aria-label="Abrir menú" onClick={()=>setMobileMenu(v=>!v)}>☰</button>
      <button className="brand-button" aria-label="Volver al inicio" onClick={()=>navigate('home')}><Logo compact/></button>
      {isActive&&!pushRegistered&&<button className="notification-entry" aria-label="Activar notificaciones" title="Activar notificaciones" onClick={()=>{if(isIOSDevice&&!isStandaloneApp){installApp();return;}enablePushNotifications();}} disabled={pushBusy}><Icon name="bell"/></button>}
      <button className="install-button" onClick={installApp}>Instalar</button>
      <button className="admin-entry" onClick={openAdmin}>{isAdmin&&page==='admin'?'Inicio':'Admin'}</button>
    </header>
    <aside className="sidebar">
      <button className="side-brand" onClick={()=>navigate('home')}><Logo/><p>UNITED BY THE FROST</p></button>
      <nav>{mainNav.map(([id,label,icon])=><button key={id} className={page===id?'active':''} onClick={()=>navigate(id)}><Icon name={icon}/>{label}</button>)}
        {isAdmin&&<button className={page==='admin'?'active':''} onClick={()=>navigate('admin')}><Icon name="shield"/>Panel ADM</button>}
      </nav>
      <div className="side-bottom">
        <div className="side-status"><span/> FBT · Plataforma activa</div>
        {session?.user?<button onClick={logout}><Icon name="logout"/>Cerrar sesión</button>:<button onClick={()=>{setShowLogin(true);setAuthMode('login')}}><Icon name="users"/>Iniciar sesión</button>}
      </div>
    </aside>
    <main className="main-content">
      <div className="topbar">
        <div><span className="eyebrow">FROST BANDITS CLAN · FBT</span><h1>{page==='home'?'Centro de operaciones':page==='events'?'Todos los eventos':page==='calendar'?'Calendario del clan':page==='admin'?'Panel administrativo':page==='events-admin'?'Administrar eventos':page==='announcements-admin'?'Comunicados':page==='members-admin'?'Miembros del clan':page==='admins-admin'?'Equipo administrativo':'Frost Bandits'}</h1>
          {session?.user&&<div className="welcome-line">Conectado como {profile?.display_name||session.user.email} {access?.rank&&'· '+access.rank}</div>}
        </div>
        <div className="local-clock"><Icon name="clock"/><div><small>Tu hora local</small><strong>{fmt(clock,{hour:'numeric',minute:'2-digit',second:'2-digit',hourCycle:'h12'})}</strong><span>{timezone.replaceAll('_',' ')}</span></div></div>
      </div>
      {notice&&<button className="notice" onClick={()=>setNotice('')}>{notice} ×</button>}
      {error&&<div className="error-banner">{error}<button onClick={()=>setError('')}>×</button></div>}
      {dataError&&<div className="error-banner">{dataError}</div>}
      {mobileMenu&&<section className="mobile-menu-panel panel"><span className="eyebrow">NAVEGACIÓN FBT</span><h2>Menú principal</h2><div className="mobile-menu-links">{mainNav.map(([id,label,icon])=><button key={id} onClick={()=>navigate(id)}><Icon name={icon}/><span>{label}</span></button>)}{isActive&&!pushRegistered&&<button onClick={()=>{setMobileMenu(false);if(isIOSDevice&&!isStandaloneApp){installApp();return;}enablePushNotifications();}}><Icon name="bell"/><span>Activar notificaciones</span></button>}{isAdmin&&<button onClick={()=>navigate('admin')}><Icon name="shield"/><span>Panel ADM</span></button>}{session?.user&&<button onClick={logout}><Icon name="logout"/><span>Cerrar sesión</span></button>}</div></section>}

      {page==='home'&&<>
        {isActive&&!pushRegistered&&<section id="push-setup-panel" className="panel push-setup-panel"><div className="panel-title"><Icon name="bell"/><h3>{isIOSDevice&&!isStandaloneApp?'Instala FBT para activar notificaciones':'Notificaciones en este dispositivo'}</h3></div><p className="muted">{isIOSDevice&&!isStandaloneApp?'En iPhone, las notificaciones solo se pueden activar después de añadir FBT a la pantalla de inicio. Si Safari está en «Nav. privada», cambia a una pestaña normal antes de instalar.':'Actívalas para recibir avisos automáticos de cada evento y las notificaciones manuales del OWNER, incluso cuando no tengas FBT abierto.'}</p>{isIOSDevice&&!isStandaloneApp?<button className="primary-button" onClick={installApp}>Cómo instalar FBT en iPhone</button>:<button className="primary-button" onClick={enablePushNotifications} disabled={pushBusy}>{pushBusy?'Activando…':'Activar notificaciones en este dispositivo'}</button>}{pushStatus&&<small className="push-status">{pushStatus}</small>}</section>}
        {can('analytics.view')&&<section className="analytics-card">
          <span>ESTADÍSTICAS FBT</span><div className="analytics-grid">
            <div><strong>{events.length}</strong><small>Eventos registrados</small></div>
            <div><strong>{announcements.length}</strong><small>Comunicados recientes</small></div>
            <div><strong>{ranks.length}</strong><small>Rangos del clan</small></div>
            <div><strong>{upcoming.length}</strong><small>Próximos eventos</small></div>
            <div><strong>{access?.status==='active'?'Activo':'—'}</strong><small>Estado de propietario</small></div>
          </div><small>Datos reales de la plataforma FBT · no se muestran métricas de visitas que aún no están registradas.</small>
        </section>}
        <section className="hero-banner hero-banner-logo-only" aria-label="Frost Bandits Clan"><div className="hero-lines"/><div className="hero-center-emblem">{brandMedia.logo_url?(brandMedia.media_type==='video'?<video className="brand-media-square" src={brandMedia.logo_url} autoPlay muted loop playsInline preload="metadata"/>:<img className="brand-media-square" src={brandMedia.logo_url} alt="Emblema principal Frost Bandits Clan"/>):<Logo compact/>}</div></section>
        {access?.status==='pending'&&<div className="pending-banner"><Icon name="shield"/> Tu cuenta está pendiente de aprobación. Mientras tanto puedes consultar los eventos publicados.</div>}
        {access?.status==='suspended'&&<div className="pending-banner">Tu acceso está suspendido. Contacta al equipo del clan para recibir ayuda.</div>}
        <div className="section-heading"><div><span className="eyebrow">NO TE LO PIERDAS</span><h2>Próximos eventos</h2></div><button className="text-button" onClick={()=>navigate('events')}>Ver todos <b>→</b></button></div>
        {dataLoading?<div className="empty-state"><Icon name="snow"/><h3>Preparando la agenda…</h3></div>:upcoming.length?<div className="events-list">{upcoming.slice(0,4).map(event=><EventCard key={event.id} event={event} canRsvp={isActive} busy={rsvpBusy===event.id} onRsvp={rsvp} canManualNotify={isAdmin} onManualNotify={sendEventNotice} manualBusy={manualEventBusy===event.id}/>)}</div>:<div className="empty-state"><Icon name="calendar"/><h3>Aún no hay próximos eventos</h3><p>Cuando el equipo FBT programe una nueva actividad, aparecerá aquí.</p></div>}
        {pastEvents.length>0&&<section className="past-events-section"><div className="section-heading"><div><span className="eyebrow">HISTORIAL DEL CLAN</span><h2>Eventos anteriores</h2></div></div><div className="events-list">{pastEvents.slice(0,3).map(event=><EventCard key={event.id} event={event} canRsvp={false} canManualNotify={isAdmin} onManualNotify={sendEventNotice} manualBusy={manualEventBusy===event.id}/>)}</div></section>}
        <div className="bottom-grid">
          <section className="panel"><div className="panel-title"><Icon name="bell"/><h3>Noticias del clan</h3></div>{announcements.length?announcements.slice(0,3).map(a=><article className="announcement-mini" key={a.id}><b>{a.title}</b><p>{a.body}</p><small>{fmt(a.published_at||a.created_at)}</small></article>):<p className="muted">Los comunicados oficiales aparecerán aquí.</p>}</section>
          <section className="panel"><div className="panel-title"><Icon name="snow"/><h3>Información del clan</h3></div><p className="muted">Frost Bandits Clan es una comunidad unida por la estrategia, la lealtad y el espíritu de equipo. Consulta la agenda para no perderte ninguna actividad.</p><div className="timezone-pill"><Icon name="clock"/> Zona detectada: <b>{timezone}</b></div></section>
          <section className="panel feature-panel"><span className="eyebrow">UNITED BY THE FROST</span><h3>Una manada.<br/>Una sola fuerza.</h3><p>Nos vemos en el próximo evento.</p></section>
        </div>
      </>}
      {page==='events'&&<><div className="section-heading"><div><span className="eyebrow">AGENDA FBT</span><h2>Todos los eventos</h2></div><span className="muted">{upcoming.length} próximos · {pastEvents.length} anteriores</span></div>{upcoming.length>0&&<><h3 className="subheading">Próximos eventos</h3><div className="events-list">{upcoming.map(event=><EventCard key={event.id} event={event} canRsvp={isActive} busy={rsvpBusy===event.id} onRsvp={rsvp} canManualNotify={isAdmin} onManualNotify={sendEventNotice} manualBusy={manualEventBusy===event.id}/>)}</div></>}{pastEvents.length>0&&<><h3 className="subheading">Eventos anteriores</h3><div className="events-list">{pastEvents.map(event=><EventCard key={event.id} event={event} canRsvp={false} canManualNotify={isAdmin} onManualNotify={sendEventNotice} manualBusy={manualEventBusy===event.id}/>)}</div></>}{upcoming.length===0&&pastEvents.length===0&&<div className="empty-state"><Icon name="calendar"/><h3>No hay eventos publicados</h3><p>Vuelve pronto para consultar las nuevas actividades.</p></div>}</>}
      {page==='calendar'&&<section className="panel calendar-panel"><div className="section-heading"><div><span className="eyebrow">VISTA MENSUAL</span><h2>{fmt(clock,{month:'long',year:'numeric'})}</h2></div></div><div className="calendar-grid">{['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'].map(day=><b key={day}>{day}</b>)}{Array.from({length:new Date(clock.getFullYear(),clock.getMonth(),1).getDay()},(_,i)=><span key={'empty-'+i}/>)}{Array.from({length:new Date(clock.getFullYear(),clock.getMonth()+1,0).getDate()},(_,i)=>{const n=i+1;const dayEvents=publishedEvents.filter(e=>{const d=new Date(e.starts_at);return d.getFullYear()===clock.getFullYear()&&d.getMonth()===clock.getMonth()&&d.getDate()===n});return <div key={n} className={'calendar-day '+(n===clock.getDate()?'today':'')}><span>{n}</span>{dayEvents.map(e=><small key={e.id} title={e.title}>{e.title}</small>)}</div>})}</div></section>}
      {page==='admin'&&<section className="admin-welcome"><span className="eyebrow">ACCESO AUTORIZADO</span><h2>Panel de administración</h2><p>Bienvenido, {profile?.display_name||session?.user?.email}. Tus herramientas dependen de los permisos asignados.</p>{isAdmin?<><div className="admin-grid">{adminCards.map(item=><button className="admin-card" key={item[0]} onClick={()=>navigate(item[0])}><Icon name={item[4]}/><b>{item[1]}</b><span>{item[2]}</span><em>Abrir panel →</em></button>)}</div>{can('events.manage')&&<div className="admin-quick-actions"><div><b>Agenda del clan</b><span>Publica una nueva actividad o administra las existentes.</span></div><button className="primary-button" onClick={()=>{clearEventForm();navigate('events-admin')}}><Icon name="plus"/> Crear evento</button></div>}</>:<div className="empty-state"><h3>Acceso restringido</h3><p>Tu cuenta no tiene permisos para el modo administrativo.</p><button className="outline-button" onClick={openAdmin}>Actualizar mis permisos</button></div>}</section>}
      {page==='events-admin'&&can('events.manage')&&<section className="panel form-panel"><span className="eyebrow">GESTIÓN DE AGENDA</span><h2>{editingEvent?'Editar evento':'Publicar nuevo evento'}</h2><form onSubmit={saveEvent}>
        <label>Nombre del evento<input required value={eventTitle} onChange={e=>setEventTitle(e.target.value)} placeholder="Ej. Torneo Frost Arena"/></label>
        <label>Descripción<textarea required value={eventDescription} onChange={e=>setEventDescription(e.target.value)} placeholder="Detalles de la actividad"/></label>
        <div className="form-row"><label>Fecha y hora<input required type="datetime-local" value={eventDate} onChange={e=>setEventDate(e.target.value)}/></label><label>Ubicación o plataforma<input value={eventLocation} onChange={e=>setEventLocation(e.target.value)} placeholder="Roblox, Discord…"/></label></div>
        <label>Enlace directo de la experiencia Roblox<input type="url" value={eventRobloxUrl} onChange={e=>setEventRobloxUrl(e.target.value)} placeholder="https://www.roblox.com/share?code=…"/><small>Opcional. En la tarjeta aparecerá el botón «Abrir Roblox».</small></label>
        <label>Imagen del evento · desde tu galería<input type="file" accept="image/*" onChange={e=>{const file=e.target.files?.[0]||null;setEventImageFile(file);if(file)setEventImage('');}}/><small>Elige una foto de tu galería o archivos. JPG, PNG, WEBP, GIF, AVIF o HEIC · máximo 10 MB.</small></label>
        {eventImageFile&&<div className="event-image-preview"><img src={eventImagePreview} alt="Vista previa de la imagen seleccionada"/><button type="button" className="outline-button" onClick={()=>setEventImageFile(null)}>Quitar imagen</button></div>}
        <label>O pega una URL de imagen (opcional)<input type="url" value={eventImage} onChange={e=>{setEventImage(e.target.value);setEventImageFile(null);}} placeholder="https://…"/></label>
        {eventImage&&!eventImageFile&&<div className="event-image-preview"><img src={eventImage} alt="Vista previa de imagen"/></div>}
        <div className="form-actions"><button className="primary-button" disabled={busy}>{busy?'Guardando…':editingEvent?'Guardar cambios':'Publicar evento'}</button>{editingEvent&&<button type="button" className="outline-button" onClick={clearEventForm}>Cancelar edición</button>}</div>
      </form><h3 className="subheading">Eventos existentes</h3>{events.filter(event=>event.status!=='cancelled'&&eventExpiry(event)>Date.now()).map(event=><div className="manage-row" key={event.id}><div><b>{event.title}</b><small>{fmt(event.starts_at)} · {event.status}</small></div><div className="manage-actions"><button className="outline-button" onClick={()=>startEdit(event)}>Editar</button><button className="danger-button" onClick={()=>cancelEvent(event)}>Cancelar</button></div></div>)}</section>}

      {page==='brand-admin'&&isOwner&&<section className="panel form-panel brand-admin-panel"><span className="eyebrow">PERSONALIZACIÓN EXCLUSIVA DEL OWNER</span><h2>Emblema principal de FBT</h2><p className="muted">Selecciona una imagen o un video desde tu galería. Se mostrará dentro del mismo cuadro cuadrado de la portada, sin deformarse.</p><div className="brand-media-preview">{brandMediaFile?(brandMediaFile.type.startsWith('video/')?<video src={brandMediaPreview} autoPlay muted loop playsInline/>:<img src={brandMediaPreview} alt="Vista previa del nuevo emblema"/>):brandMedia.logo_url?(brandMedia.media_type==='video'?<video src={brandMedia.logo_url} autoPlay muted loop playsInline/>:<img src={brandMedia.logo_url} alt="Emblema actual"/>):<Logo compact/>}</div><form onSubmit={saveBrandMedia}><label>Elegir desde galería · imagen o video<input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,video/mp4,video/webm,video/quicktime" onChange={e=>setBrandMediaFile(e.target.files?.[0]||null)}/><small>Imágenes: JPG, PNG, WEBP, GIF o AVIF. Videos: MP4, WEBM o MOV. Máximo 50 MB.</small></label><div className="form-actions"><button className="primary-button" disabled={busy||!brandMediaFile}>{busy?'Guardando…':'Guardar emblema'}</button><button type="button" className="outline-button" disabled={busy} onClick={resetBrandMedia}>Restaurar logo predeterminado</button></div></form></section>}
      {page==='announcements-admin'&&can('announcements.manage')&&<section className="panel form-panel"><span className="eyebrow">COMUNICACIÓN DEL CLAN</span><h2>Publicar comunicado</h2><form onSubmit={saveAnnouncement}><label>Título<input required value={announcementTitle} onChange={e=>setAnnouncementTitle(e.target.value)} placeholder="Aviso importante"/></label><label>Mensaje<textarea required value={announcementBody} onChange={e=>setAnnouncementBody(e.target.value)} placeholder="Escribe el comunicado…"/></label><label>Destinatarios<select value={announcementAudience} onChange={e=>setAnnouncementAudience(e.target.value)}><option value="all">Todo el clan</option><option value="MEMBER">Miembros</option><option value="ADM">Administradores</option><option value="OWNER">Solo propietario</option></select></label><button className="primary-button" disabled={busy}>{busy?'Publicando…':'Publicar comunicado'}</button></form></section>}
      {page==='members-admin'&&can('members.view')&&<section className="panel form-panel"><span className="eyebrow">DIRECTORIO FBT</span><h2>Miembros del clan</h2><button className="outline-button" onClick={loadMembers} disabled={loadingMembers}>{loadingMembers?'Actualizando…':'Actualizar lista'}</button>{members.length?members.map(member=><div className="member-row" key={member.user_id}><div className="member-avatar"><Icon name="shield"/></div><div className="member-info"><b>{member.display_name}</b><small>{member.username||'Sin usuario'} · {member.role_key} · {member.rank_key}</small><span className={'status status-'+member.member_status}>{member.member_status==='active'?'Activo':member.member_status==='pending'?'Pendiente':'Suspendido'}</span></div><div className="member-controls">
        {member.role_key!=='OWNER'&&member.user_id!==session?.user?.id&&can('members.manage')&&<select aria-label="Estado del miembro" value={member.member_status} onChange={e=>changeMember(member.user_id,'member_status',e.target.value)}><option value="pending">Pendiente</option><option value="active">Activo</option><option value="suspended">Suspendido</option></select>}
        {member.role_key!=='OWNER'&&member.user_id!==session?.user?.id&&can('ranks.manage')&&<select aria-label="Rango" value={member.rank_key} onChange={e=>changeMember(member.user_id,'rank_key',e.target.value)}>{ranks.map(rank=><option key={rank.rank_key} value={rank.rank_key}>{rank.rank_name}</option>)}</select>}
        {can('admins.manage')&&member.role_key!=='OWNER'&&member.user_id!==session?.user?.id&&<select aria-label="Rol" value={member.role_key} onChange={e=>changeMember(member.user_id,'role_key',e.target.value)}><option value="MEMBER">Miembro</option><option value="ADM">ADM</option></select>}
        {isOwner&&member.role_key!=='OWNER'&&member.user_id!==session?.user?.id&&<button type="button" className="danger-button" disabled={busy} onClick={()=>deleteMember(member)}>Eliminar</button>}
      </div></div>):<p className="muted">{loadingMembers?'Cargando miembros…':'No hay miembros disponibles o tu cuenta no tiene acceso al directorio.'}</p>}</section>}
      {page==='notifications-admin'&&can('notifications.manage')&&<section className="panel form-panel"><span className="eyebrow">CENTRO DE AVISOS</span><h2>Notificaciones automáticas y manuales</h2><p className="muted">Automáticas por evento: 5 el día del evento (8:00, 11:00, 14:00, 17:00 y 20:00); 3 el día anterior para el evento más próximo (9:00, 14:00 y 19:00); y 4 en la última hora (60, 45, 30 y 15 minutos). Se calculan con la zona horaria registrada en cada dispositivo.</p>{!isOwner?<p className="muted">Las notificaciones automáticas de eventos funcionan por horario. El envío manual está reservado exclusivamente al OWNER.</p>:<><p className="muted">Control manual exclusivo del OWNER. El aviso se enviará a la bandeja FBT y como notificación push a los dispositivos que hayan activado los avisos.</p><button type="button" className="outline-button" onClick={sendNearestEventNotice} disabled={busy}>{busy?'Enviando…':'Enviar aviso manual del próximo evento a todos'}</button><form onSubmit={sendInternalNotice}><label>Título<input required maxLength={100} value={notificationTitle} onChange={e=>setNotificationTitle(e.target.value)}/></label><label>Mensaje<textarea required maxLength={1000} value={notificationBody} onChange={e=>setNotificationBody(e.target.value)} placeholder="Escribe el aviso para el clan…"/></label><label>Destinatarios<select value={notificationAudience} onChange={e=>setNotificationAudience(e.target.value)}><option value="all">Todo el clan activo</option><option value="MEMBER">Miembros</option><option value="ADM">Administradores</option><option value="OWNER">Propietario</option></select></label><button className="primary-button" disabled={busy}>{busy?'Enviando…':'Enviar aviso'}</button></form></>}</section>}
      {page==='admins-admin'&&can('admins.manage')&&<section className="panel form-panel"><span className="eyebrow">CONTROL EXCLUSIVO DEL OWNER</span><h2>Equipo administrativo</h2><form onSubmit={createInvite}><label>Correo del nuevo ADM<input required type="email" value={inviteEmail} onChange={e=>setInviteEmail(e.target.value)} placeholder="correo@ejemplo.com"/></label><button className="primary-button" disabled={busy}>{busy?'Generando…':'Crear invitación segura'}</button></form>{inviteLink&&<div className="invite-box"><label>Enlace de invitación<input readOnly value={inviteLink}/></label><button className="outline-button" onClick={()=>navigator.clipboard.writeText(inviteLink).then(()=>setNotice('Invitación copiada.'))}>Copiar enlace</button></div>}<h3 className="subheading">Administradores registrados</h3><button className="outline-button" onClick={loadAdmins} disabled={loadingAdmins}>{loadingAdmins?'Cargando…':'Actualizar equipo'}</button>{adminRoster.map(row=><div className="admin-member" key={row.user_id}><div><b>{row.display_name||row.email}</b><small>{row.email} · {row.role_key} · {row.member_status}</small></div>{row.role_key==='ADM'&&isOwner&&<button type="button" className="danger-button" disabled={busy} onClick={()=>deleteMember({...row,username:row.display_name})}>Eliminar cuenta</button>}{row.role_key==='ADM'&&<div className="permission-list">{PERMISSIONS.filter(p=>p[0]!=='admins.manage').map(p=>{const state=(permissionRows[row.user_id]||[]).find(x=>x.permission_key===p[0]);return <label key={p[0]}><input type="checkbox" checked={!!state?.enabled} onChange={e=>changePermission(row.user_id,p[0],e.target.checked)}/>{p[1]}</label>})}</div>}</div>)}</section>}
      <footer>© {new Date().getFullYear()} FROST BANDITS CLAN <span>UNITED BY THE FROST.</span></footer>
    </main>
    {showLogin&&<div className="modal-backdrop" onClick={()=>{if(!recoveryMode)setShowLogin(false)}}><section className="login-modal" onClick={e=>e.stopPropagation()}><button className="close-modal" onClick={()=>{setShowLogin(false);setRecoveryMode(false)}}>×</button><Logo/><span className="eyebrow">{recoveryMode?'RECUPERACIÓN SEGURA':inviteToken?'INVITACIÓN ADMINISTRATIVA':authMode==='signup'?'REGISTRO DE MIEMBRO':'ACCESO DE CLAN'}</span><h2>{recoveryMode?'Crea tu nueva contraseña':inviteToken?'Ingresar al modo ADM':authMode==='signup'?'Únete a Frost Bandits':'Acceso administrativo'}</h2><p>{recoveryMode?'El enlace fue validado. Escribe y confirma tu nueva contraseña para recuperar el acceso.':inviteToken?'Escribe tu nombre de usuario, el correo autorizado y crea una contraseña para entrar en futuras ocasiones.':authMode==='signup'?'Crea tu cuenta para entrar a la comunidad. La aprobación corresponde al OWNER.':'El modo ADM está reservado a cuentas autorizadas.'}</p>{recoveryMode?<form onSubmit={saveNewPassword}><label>Nueva contraseña<input required type="password" minLength={8} autoComplete="new-password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} placeholder="Mínimo 8 caracteres"/></label><label>Confirmar contraseña<input required type="password" minLength={8} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Repite la contraseña"/></label><button className="primary-button" disabled={busy}>{busy?'Guardando…':'Guardar nueva contraseña'}</button></form>:<><form onSubmit={submitAuth}>{inviteToken?<label>Nombre de usuario<input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" autoComplete="username" value={username} onChange={e=>setUsername(e.target.value.toLowerCase())} placeholder="Ej. Frost_King"/><small>3–24 caracteres: letras, números y guion bajo. Si está ocupado, podrás elegir otro.</small></label>:authMode==='signup'&&<label>Nombre visible<input required maxLength={80} value={displayName} onChange={e=>setDisplayName(e.target.value)} placeholder="Escribe tu nombre"/></label>}<label>Correo electrónico<input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="correo@ejemplo.com" autoComplete="email"/></label>{inviteToken?<><label>Crear contraseña<input required type="password" minLength={8} autoComplete="new-password" value={invitePassword} onChange={e=>setInvitePassword(e.target.value)} placeholder="Mínimo 8 caracteres"/></label><label>Confirmar contraseña<input required type="password" minLength={8} autoComplete="new-password" value={invitePasswordConfirm} onChange={e=>setInvitePasswordConfirm(e.target.value)} placeholder="Repite la contraseña"/></label></>:<label>Contraseña<input required type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Tu contraseña" autoComplete={authMode==='signup'?'new-password':'current-password'}/></label>}<button className="primary-button" disabled={busy||cooldown>0}>{busy?'Procesando…':cooldown>0?'Espera '+cooldown+'s':inviteToken?'Ingresar':authMode==='signup'?'Crear cuenta':'Iniciar sesión'}</button></form>{!inviteToken&&authMode==='login'&&<button className="forgot-link" disabled={busy||cooldown>0} onClick={requestPasswordReset}>{cooldown>0?'Espera '+cooldown+'s para volver a solicitar':'Olvidé mi contraseña'}</button>}{!inviteToken&&<button className="switch-auth" onClick={()=>{setAuthMode(authMode==='login'?'signup':'login');setError('');setNotice('')}}>{authMode==='login'?'¿Nuevo en FBT? Crear cuenta':'Ya tengo cuenta · Iniciar sesión'}</button>}</>}</section></div>}
  </div>;
}
