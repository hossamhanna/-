import {cookies,headers} from 'next/headers';import {randomBytes,createHash,randomUUID} from 'node:crypto';import {eq} from 'drizzle-orm';import {db} from '@/db';import {users} from '@/db/schema';import {session,checkActive} from '@/lib/security';import {serviceConfig} from '@/lib/services';
export const dynamic='force-dynamic';
// Relative redirects keep the visitor on the address their browser actually uses, even behind a gateway.
const go=(path:string)=>new Response(null,{status:302,headers:{Location:path,'Cache-Control':'no-store'}});
export async function GET(req:Request,{params}:{params:Promise<{provider:string}>}){const {provider}=await params;if(provider!=='google'&&provider!=='facebook')return go('/login?oauth=failed');const g=provider==='google',cfg=await serviceConfig(),creds=g?cfg.google:cfg.facebook;if(!creds)return go('/login?oauth=setup-'+provider);
 const url=new URL(req.url),c=await cookies(),ck='waqar_oauth_'+provider;
 try{
  if(!url.searchParams.has('code')&&!url.searchParams.has('error')){
   // Public address: configured APP_URL, else the address the owner saved from the dashboard, else forwarded headers.
   const h=await headers(),host=h.get('x-forwarded-host')?.split(',')[0].trim()||h.get('host')||'localhost',local=/^(localhost|127\.)/.test(host);const base=cfg.baseUrl||`${h.get('x-forwarded-proto')?.split(',')[0].trim()||(local?'http':'https')}://${host}`;
   const next=url.searchParams.get('next')||'',dest=/^\/(?!\/)[A-Za-z0-9_\/-]{1,120}$/.test(next)?next:'';
   const state=randomBytes(32).toString('hex'),v=randomBytes(48).toString('base64url');c.set(ck,[state,v,dest,base].join('|'),{httpOnly:true,secure:base.startsWith('https:'),sameSite:'lax',maxAge:600,path:'/api/oauth'});
   const q=new URLSearchParams({client_id:creds.id,redirect_uri:base+'/api/oauth/'+provider,response_type:'code',scope:g?'openid email profile':'email,public_profile',state});if(g){q.set('code_challenge_method','S256');q.set('code_challenge',createHash('sha256').update(v).digest('base64url'))}
   return Response.redirect((g?'https://accounts.google.com/o/oauth2/v2/auth':'https://www.facebook.com/v26.0/dialog/oauth')+'?'+q,302)}
  const [state,v,dest,base]=(c.get(ck)?.value||'').split('|');c.set(ck,'',{path:'/api/oauth',maxAge:0});if(!state||!base||state!==url.searchParams.get('state')||!url.searchParams.get('code'))return go('/login?oauth=failed');
  const body=new URLSearchParams({client_id:creds.id,client_secret:creds.secret,redirect_uri:base+'/api/oauth/'+provider,code:url.searchParams.get('code')!,grant_type:'authorization_code'});if(g)body.set('code_verifier',v);
  const token=await fetch(g?'https://oauth2.googleapis.com/token':'https://graph.facebook.com/v26.0/oauth/access_token',{method:'POST',body,cache:'no-store',signal:AbortSignal.timeout(12000)}).then(r=>r.json());if(!token.access_token)return go('/login?oauth=failed');
  const p=await fetch(g?'https://openidconnect.googleapis.com/v1/userinfo':'https://graph.facebook.com/v26.0/me?fields=id,first_name,last_name,email',{headers:{Authorization:'Bearer '+token.access_token},cache:'no-store',signal:AbortSignal.timeout(12000)}).then(r=>r.json());if(typeof p.email!=='string'||!(g?p.sub:p.id))return go('/login?oauth=failed');
  const subject=provider+':'+(g?p.sub:p.id),email=p.email.toLowerCase();let [u]=await db.select().from(users).where(eq(users.oauthSubject,subject));
  if(!u){
   // An address that already has a password account is never linked automatically; its owner signs in with the password.
   const [existing]=await db.select({id:users.id}).from(users).where(eq(users.email,email));if(existing)return go('/login?oauth=exists');
   [u]=await db.insert(users).values({id:randomUUID(),first:String(p.given_name||p.first_name||'عميل').slice(0,100),last:String(p.family_name||p.last_name||'').slice(0,100),email,oauthSubject:subject,verified:g&&p.email_verified===true}).returning()}
  checkActive(u);await session(u);return go(dest||'/account')
 }catch{return go('/login?oauth=failed')}}
