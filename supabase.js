let rfClient = null;
let rfUser = null;

async function rfInitCloud() {
  if (!window.supabase || !window.RIZIK_SUPABASE_URL || !window.RIZIK_SUPABASE_PUBLISHABLE_KEY) {
    return { connected: false, user: null };
  }
  rfClient = window.supabase.createClient(window.RIZIK_SUPABASE_URL, window.RIZIK_SUPABASE_PUBLISHABLE_KEY);
  const { data } = await rfClient.auth.getUser();
  rfUser = data?.user || null;
  rfClient.auth.onAuthStateChange((_event, session) => {
    rfUser = session?.user || null;
    window.dispatchEvent(new CustomEvent('rizik-auth-changed', { detail: rfUser }));
  });
  return { connected: true, user: rfUser };
}

async function rfSignUp(email, password) {
  return rfClient.auth.signUp({ email, password });
}
async function rfSignIn(email, password) {
  return rfClient.auth.signInWithPassword({ email, password });
}
async function rfSignOut() {
  return rfClient.auth.signOut();
}
function rfRequireUser() {
  if (!rfClient || !rfUser) throw new Error('Please sign in first.');
}

async function rfLoadData() {
  rfRequireUser();
  const [t, g] = await Promise.all([
    rfClient.from('transactions').select('*').eq('user_id', rfUser.id).order('date', { ascending: false }).order('created_at', { ascending: false }),
    rfClient.from('savings_goals').select('*').eq('user_id', rfUser.id).order('created_at', { ascending: false })
  ]);
  if (t.error) throw t.error;
  if (g.error) throw g.error;
  const rows = t.data || [];
  return { data: {
    income: rows.filter(x => x.type === 'income').map(x => ({ id:x.id, date:x.date, source:x.source||'', amount:Number(x.amount||0), note:x.note||'' })),
    expense: rows.filter(x => x.type === 'expense').map(x => ({ id:x.id, date:x.date, category:x.category||'Other', amount:Number(x.amount||0), note:x.note||'' })),
    people: rows.filter(x => x.type === 'people').map(x => ({ id:x.id, date:x.date, person:x.person||'', amount:Number(x.amount||0), reason:x.note||'', status:x.status||'Paid' })),
    goals: (g.data||[]).map(x => ({ id:x.id, name:x.name, target:Number(x.target||0), saved:Number(x.saved||0), deadline:x.deadline||'' }))
  }};
}

async function rfInsertTransaction(type, item) {
  rfRequireUser();
  const row = { user_id:rfUser.id, type, date:item.date, amount:Number(item.amount||0), source:item.source||null, category:item.category||null, person:item.person||null, note:item.note||item.reason||null, status:item.status||null };
  const { data, error } = await rfClient.from('transactions').insert(row).select().single();
  if (error) throw error;
  return data;
}
async function rfDeleteTransaction(id) {
  rfRequireUser();
  const { error } = await rfClient.from('transactions').delete().eq('id', id).eq('user_id', rfUser.id);
  if (error) throw error;
}
async function rfInsertGoal(item) {
  rfRequireUser();
  const row = { user_id:rfUser.id, name:item.name, target:Number(item.target||0), saved:Number(item.saved||0), deadline:item.deadline||null };
  const { data, error } = await rfClient.from('savings_goals').insert(row).select().single();
  if (error) throw error;
  return data;
}
async function rfUpdateGoal(id, patch) {
  rfRequireUser();
  const { data, error } = await rfClient.from('savings_goals').update(patch).eq('id', id).eq('user_id', rfUser.id).select().single();
  if (error) throw error;
  return data;
}
async function rfDeleteGoal(id) {
  rfRequireUser();
  const { error } = await rfClient.from('savings_goals').delete().eq('id', id).eq('user_id', rfUser.id);
  if (error) throw error;
}

async function rfLoadProfile() {
  rfRequireUser();
  const { data, error } = await rfClient.from('profiles').select('full_name,phone,avatar_url').eq('user_id', rfUser.id).maybeSingle();
  if (error) throw error;
  return data || { full_name:'', phone:'', avatar_url:'' };
}
async function rfUpsertProfile(patch) {
  rfRequireUser();
  const row = { user_id:rfUser.id, ...patch, updated_at:new Date().toISOString() };
  const { data, error } = await rfClient.from('profiles').upsert(row,{onConflict:'user_id'}).select('full_name,phone,avatar_url').single();
  if (error) throw error;
  return data;
}
async function rfUpdateTransaction(id, patch) {
  rfRequireUser();
  const allowed = {date:patch.date, amount:Number(patch.amount||0), source:patch.source||null, category:patch.category||null, person:patch.person||null, note:patch.note||patch.reason||null, status:patch.status||null};
  const { data, error } = await rfClient.from('transactions').update(allowed).eq('id',id).eq('user_id',rfUser.id).select().single();
  if (error) throw error;
  return data;
}
async function rfUploadAvatar(file) {
  rfRequireUser();
  const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
  const path=`${rfUser.id}/avatar-${Date.now()}.${ext}`;
  const { error:upError } = await rfClient.storage.from('profile-avatars').upload(path,file,{cacheControl:'3600',upsert:true,contentType:file.type});
  if (upError) throw upError;
  const { data } = rfClient.storage.from('profile-avatars').getPublicUrl(path);
  return data.publicUrl;
}

// v5 Pro Tools data helpers
async function rfLoadProData(){
  rfRequireUser();
  const tables=['budgets','bills','recurring_rules','net_worth_items','family_members','user_settings'];
  const out={};
  for(const t of tables){
    const q=await rfClient.from(t).select('*').eq('user_id',rfUser.id).order('created_at',{ascending:false});
    if(q.error && q.error.code!=='42P01') throw q.error;
    out[t]=q.data||[];
  }
  return out;
}
async function rfInsertPro(table,item){rfRequireUser();const row={user_id:rfUser.id,...item};const {data,error}=await rfClient.from(table).insert(row).select().single();if(error)throw error;return data;}
async function rfUpdatePro(table,id,patch){rfRequireUser();const {data,error}=await rfClient.from(table).update(patch).eq('id',id).eq('user_id',rfUser.id).select().single();if(error)throw error;return data;}
async function rfDeletePro(table,id){rfRequireUser();const {error}=await rfClient.from(table).delete().eq('id',id).eq('user_id',rfUser.id);if(error)throw error;}
