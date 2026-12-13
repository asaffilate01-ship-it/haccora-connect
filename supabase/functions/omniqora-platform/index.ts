// deno-fmt-ignore-file
// deno-lint-ignore-file no-explicit-any
import {reviewOutput,reviewSourceRefs} from "../_shared/ai-review-output.ts";
import {z} from "zod";
import {decryptSecret,encryptSecret} from "../_shared/integration-crypto.ts";
import {constantTimeEqual,env,json,preflight,requirePost} from "../_shared/http.ts";
import {requireUser,serviceClient} from "../_shared/supabase.ts";
import {ukCalendarDate,ukInspectionPeriod} from "../_shared/inspection-period.ts";
const COUNTRY_CODE="GB",TIMEZONE="Europe/London",LOCALE="en-GB";
const uuid=z.string().uuid(),httpsUrl=z.string().url().refine(v=>v.startsWith("https://"));
const aiRunStatus=z.enum(["queued","running","waiting_review","completed","failed","cancelled","stale"]);
const recentRun=z.object({omniqora_run_id:uuid,organization_id:uuid,requested_by:uuid,request_kind:z.enum(["compliance_question","inspection_readiness","allergen_review","corrective_action_review","haccp_review","regulatory_question"]),status:aiRunStatus,created_at:z.string().datetime({offset:true}),updated_at:z.string().datetime({offset:true})});
const recentRunLimit=12;
const Input=z.discriminatedUnion("action",[
 z.object({action:z.literal("provision_workspace"),omniqoraTenantId:uuid,businessName:z.string().trim().min(2).max(160),slug:z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(64),mode:z.enum(["standalone","dishbee-addon"]),existingOrganizationId:uuid.nullish(),locationName:z.string().trim().min(1).max(160).default("Main site"),address:z.record(z.string(),z.unknown()).default({})}),
 z.object({action:z.literal("bind_control_plane"),omniqoraTenantId:uuid,organizationId:uuid,controlPlaneUrl:httpsUrl,intelligenceUrl:httpsUrl,controlPlaneKey:z.string().regex(/^oqcp_[a-f0-9]{64}$/)}),
 z.object({action:z.literal("bind_dishbee_runtime"),omniqoraTenantId:uuid,organizationId:uuid,dishbeeTenantId:uuid,runtimeToken:z.string().min(32).max(512),locations:z.array(z.object({dishbeeLocationId:uuid,haccoraLocationId:uuid})).min(1).max(200)}),
 z.object({action:z.literal("provision_location"),omniqoraTenantId:uuid,organizationId:uuid,omniqoraLocationId:uuid,name:z.string().trim().min(1).max(160),address:z.record(z.string(),z.unknown()).default({}),timezone:z.string().trim().min(1).max(80).default(TIMEZONE)}),
 z.object({action:z.literal("status")}),
 z.object({action:z.literal("ai_start"),kind:z.enum(["compliance_question","inspection_readiness","allergen_review","corrective_action_review","haccp_review","regulatory_question"]),question:z.string().trim().min(10).max(3000)}),
 z.object({action:z.literal("ai_status"),runId:uuid}),
 z.object({action:z.literal("ai_recent")}),
 z.object({action:z.literal("validate_projection"),omniqoraTenantId:uuid,sourceProduct:z.literal("dishbee"),sourceEventId:z.string().min(1).max(160),entityType:z.enum(["location","user","menu_item","recipe","ingredient","supplier","equipment"]),externalId:z.string().min(1).max(200),operation:z.enum(["upsert","archive"]),revision:z.number().int().min(1),payload:z.record(z.string(),z.unknown()).default({})}),
 z.object({action:z.literal("sync_projection"),omniqoraTenantId:uuid,sourceProduct:z.literal("dishbee"),sourceEventId:z.string().min(1).max(160),entityType:z.enum(["location","user","menu_item","recipe","ingredient","supplier","equipment"]),externalId:z.string().min(1).max(200),operation:z.enum(["upsert","archive"]),revision:z.number().int().min(1),payload:z.record(z.string(),z.unknown()).default({})}),
 z.object({action:z.literal("compliance_summary"),omniqoraTenantId:uuid})
]);
async function readInput(r:Request){const n=Number(r.headers.get("content-length")??"0");if(Number.isFinite(n)&&n>65536)throw new Error("body_too_large");const raw=await r.text();if(new TextEncoder().encode(raw).byteLength>65536)throw new Error("body_too_large");return Input.parse(JSON.parse(raw));}
function secret(r:Request,h:string,e:string){const a=r.headers.get(h)??"",b=env(e);return a.length>=32&&b.length>=32&&constantTimeEqual(a,b);}
function url(v:string){const u=new URL(v);if(u.protocol!=="https:")throw new Error("https_required");return u.toString();}
async function actor(r:Request){const {client,user}=await requireUser(r);const {data,error}=await client.rpc("get_my_context");if(error)throw error;const x=(data??{}) as Record<string,unknown>;const organizationId=typeof x.organization_id==="string"?x.organization_id:null,role=typeof x.role==="string"?x.role:"";if(!organizationId)throw new Error("workspace_required");return{client,user,organizationId,role,membershipStatus:x.membership_status,serviceStatus:x.service_status};}
async function snapshot(c:any){if(!c.control_plane_url||!c.encrypted_control_plane_key)throw new Error("control_plane_not_bound");const key=await decryptSecret(c.encrypted_control_plane_key);const res=await fetch(url(c.control_plane_url),{method:"POST",headers:{authorization:`Bearer ${key}`,"content-type":"application/json"},body:JSON.stringify({productKey:"haccora",externalTenantId:c.organization_id})});if(!res.ok)throw new Error(`control_plane_${res.status}`);const s=await res.json() as Record<string,any>;if(s.productKey!=="haccora"||s.internalTenantId!==c.omniqora_tenant_id||s.externalTenantId!==c.organization_id||s.tenant?.country_code!==COUNTRY_CODE)throw new Error("control_plane_scope_mismatch");return{s,key};}
const entitled=(s:any,k:string)=>s.entitlements?.[k]?.enabled===true;
class OmniqoraNotConnected extends Error {}
async function refresh(db:any,org:string){
 const q=await db.from("omniqora_connections").select("*").eq("organization_id",org).maybeSingle();
 if(q.error)throw new Error("omniqora_connection_unavailable");
 if(!q.data||q.data.status==="disabled")throw new OmniqoraNotConnected("omniqora_not_connected");
 if(q.data.country_code!==COUNTRY_CODE)throw new Error("omniqora_connection_scope_mismatch");
 // Compare-and-set against the original scoped record. A concurrent disable or rebind
 // must not be overwritten by a late provider response.
 const guardedUpdate=(values:Record<string,unknown>)=>db.from("omniqora_connections")
  .update(values).eq("organization_id",org).eq("status",q.data.status).eq("updated_at",q.data.updated_at);
 let s:any,key:string;
 try{
  ({s,key}=await snapshot(q.data));
 }catch{
  await guardedUpdate({status:"degraded",last_error:"snapshot_failed",updated_at:new Date().toISOString()});
  throw new Error("omniqora_snapshot_unavailable");
 }
 const saved=await guardedUpdate({entitlement_snapshot:s,snapshot_generated_at:s.generatedAt??new Date().toISOString(),status:"connected",last_error:null,last_synced_at:new Date().toISOString(),updated_at:new Date().toISOString()}).select("organization_id").maybeSingle();
 if(saved.error||saved.data?.organization_id!==org)throw new Error("omniqora_snapshot_persistence_unverified");
 return{connection:{...q.data,status:"connected"},s,key};
}
async function evidence(db:any,org:string,scope:"actor_visible_organization"|"connected_organization",now=new Date()){
 const today=ukCalendarDate(now),day=ukInspectionPeriod(today,today),week=ukInspectionPeriod(ukCalendarDate(now,-6),today),thirty=ukCalendarDate(now,30);
 const count=async(t:string,f?:(q:any)=>any)=>{
  try{
   let q=db.from(t).select("id",{count:"exact",head:true}).eq("organization_id",org);
   if(f)q=f(q);
   const r=await q;
   return !r.error&&typeof r.count==="number"&&Number.isSafeInteger(r.count)&&r.count>=0?r.count:null;
  }catch{return null;}
 };
 const [a,b,c,d,e,f,g,h]=await Promise.all([
  count("checks",q=>q.neq("status","completed").gte("created_at",day.start).lt("created_at",day.end)),
  count("corrective_actions",q=>q.in("status",["open","in_progress"])),
  count("temperature_logs",q=>q.in("status",["out_of_range","alert"]).gte("logged_at",week.start).lt("logged_at",week.end)),
  count("incidents",q=>q.neq("status","closed")),
  count("training_records",q=>q.gte("certificate_valid_to",today).lte("certificate_valid_to",thirty)),
  count("site_safe_methods",q=>q.eq("status","active")),
  count("training_records",q=>q.lt("certificate_valid_to",today)),
  count("training_records",q=>q.is("certificate_valid_to",null)),
 ]);
 const counts={openChecks:a,openCorrectiveActions:b,temperatureExceptions7d:c,openIncidents:d,trainingDue30d:e,adoptedSafeMethods:f,trainingExpired:g,trainingMissingExpiry:h};
 const unavailableEvidence=Object.entries(counts).filter(([,value])=>value===null).map(([key])=>key);
 return {generatedAt:now.toISOString(),jurisdiction:COUNTRY_CODE,locale:LOCALE,timezone:TIMEZONE,scope,calendarDate:today,temperatureWindow:{from:week.from,to:week.to},complete:unavailableEvidence.length===0,unavailableEvidence,...counts};
}
async function sha256Hex(value:string){const bytes=new TextEncoder().encode(value);const digest=await crypto.subtle.digest("SHA-256",bytes);return Array.from(new Uint8Array(digest)).map(b=>b.toString(16).padStart(2,"0")).join("");}
async function ensureDishbeeServiceActor(db:any,organizationId:string,defaultLocationId:string){
 const email=`dishbee-runtime-${organizationId}@integration.haccora.invalid`;
 const existingConnection=await db.from("dishbee_runtime_connections").select("actor_user_id").eq("organization_id",organizationId).maybeSingle();
 if(existingConnection.data?.actor_user_id)return String(existingConnection.data.actor_user_id);
 let user:any=null;
 for(let page=1;page<=20&&!user;page++){
   const listed=await db.auth.admin.listUsers({page,perPage:200});
   if(listed.error)throw listed.error;
   user=listed.data.users.find((candidate:any)=>String(candidate.email??"").toLowerCase()===email);
   if(listed.data.users.length<200)break;
 }
 if(!user){
   const created=await db.auth.admin.createUser({
     email,email_confirm:true,
     user_metadata:{system_actor:true,source:"dishbee-runtime",organization_id:organizationId},
   });
   if(created.error||!created.data.user)throw created.error??new Error("dishbee_runtime_actor_create_failed");
   user=created.data.user;
 }
 const membership=await db.from("organization_memberships").upsert({
   organization_id:organizationId,user_id:user.id,role:"staff",status:"active",
   default_location_id:defaultLocationId,accepted_at:new Date().toISOString(),
 }).select("id").single();
 if(membership.error)throw membership.error;
 return String(user.id);
}
async function intelligence(c:any,key:string,body:Record<string,unknown>){if(!c.intelligence_url)throw new Error("intelligence_not_bound");const res=await fetch(url(c.intelligence_url),{method:"POST",headers:{authorization:`Bearer ${key}`,"content-type":"application/json"},body:JSON.stringify(body)});const data=await res.json().catch(()=>({error:"invalid_response"}));if(!res.ok)throw new Error(String((data as any).error??`intelligence_${res.status}`));return data as any;}
Deno.serve(async r=>{const early=preflight(r)??requirePost(r);if(early)return early;try{const i=await readInput(r),db=serviceClient();
 if(i.action==="provision_workspace"){if(!secret(r,"x-omniqora-provisioning-secret","OMNIQORA_PROVISIONING_SECRET"))return json(r,{error:"forbidden"},403);const old=await db.from("omniqora_connections").select("organization_id,mode,status").eq("omniqora_tenant_id",i.omniqoraTenantId).maybeSingle();if(old.data)return json(r,{ok:true,organizationId:old.data.organization_id,status:old.data.status,idempotent:true});let organizationId=i.existingOrganizationId??null,locationId:string|null=null;if(i.mode==="standalone"&&!organizationId)return json(r,{error:"standalone_requires_existing_haccora_workspace"},409);if(organizationId){const o=await db.from("organizations").select("id,country_code").eq("id",organizationId).maybeSingle();if(!o.data||o.data.country_code!==COUNTRY_CODE)return json(r,{error:"existing_workspace_country_mismatch"},409);}else{const slug=`${i.slug.slice(0,54)}-${i.omniqoraTenantId.slice(0,8)}`;const o=await db.from("organizations").insert({name:i.businessName,slug,country_code:COUNTRY_CODE,timezone:TIMEZONE,enabled_modules:["haccp","temperature","cleaning","menu","purchasing","rota","training","audits"],created_by:null}).select("id").single();if(o.error)throw o.error;organizationId=o.data.id;const l=await db.from("locations").insert({organization_id:organizationId,name:i.locationName,timezone:TIMEZONE,address:{...i.address,country:COUNTRY_CODE}}).select("id").single();if(l.error)throw l.error;locationId=l.data.id;}const ins=await db.from("omniqora_connections").insert({organization_id:organizationId,omniqora_tenant_id:i.omniqoraTenantId,mode:i.mode,country_code:COUNTRY_CODE,status:"provisioned"});if(ins.error)throw ins.error;return json(r,{ok:true,organizationId,locationId,status:"provisioned"},201);}
 if(i.action==="bind_control_plane"){if(!secret(r,"x-omniqora-provisioning-secret","OMNIQORA_PROVISIONING_SECRET"))return json(r,{error:"forbidden"},403);const cur=await db.from("omniqora_connections").select("*").eq("organization_id",i.organizationId).eq("omniqora_tenant_id",i.omniqoraTenantId).maybeSingle();if(!cur.data)return json(r,{error:"workspace_not_provisioned"},404);const probe={...cur.data,control_plane_url:url(i.controlPlaneUrl),intelligence_url:url(i.intelligenceUrl),encrypted_control_plane_key:await encryptSecret(i.controlPlaneKey)};const {s}=await snapshot(probe);const up=await db.from("omniqora_connections").update({control_plane_url:probe.control_plane_url,intelligence_url:probe.intelligence_url,encrypted_control_plane_key:probe.encrypted_control_plane_key,entitlement_snapshot:s,snapshot_generated_at:s.generatedAt??new Date().toISOString(),status:"connected",last_error:null,last_synced_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("organization_id",i.organizationId);if(up.error)throw up.error;return json(r,{ok:true,organizationId:i.organizationId,status:"connected"});}
 if(i.action==="provision_location"){
   if(!secret(r,"x-omniqora-provisioning-secret","OMNIQORA_PROVISIONING_SECRET"))return json(r,{error:"forbidden"},403);
   const cn=await db.from("omniqora_connections").select("organization_id,omniqora_tenant_id,status").eq("organization_id",i.organizationId).eq("omniqora_tenant_id",i.omniqoraTenantId).maybeSingle();
   if(!cn.data||cn.data.status==="disabled")return json(r,{error:"workspace_not_connected"},404);
   const existing=await db.from("omniqora_location_links").select("haccora_location_id").eq("organization_id",i.organizationId).eq("omniqora_location_id",i.omniqoraLocationId).maybeSingle();
   if(existing.error)throw existing.error;
   if(existing.data){
     return json(r,{ok:true,organizationId:i.organizationId,omniqoraLocationId:i.omniqoraLocationId,haccoraLocationId:existing.data.haccora_location_id,idempotent:true});
   }
   const loc=await db.from("locations").insert({
     organization_id:i.organizationId,name:i.name,timezone:i.timezone,
     address:{...i.address,country:COUNTRY_CODE,omniqoraLocationId:i.omniqoraLocationId},
   }).select("id").single();
   if(loc.error)throw loc.error;
   const link=await db.from("omniqora_location_links").insert({
     organization_id:i.organizationId,omniqora_tenant_id:i.omniqoraTenantId,
     omniqora_location_id:i.omniqoraLocationId,haccora_location_id:loc.data.id,
   });
   if(link.error)throw link.error;
   return json(r,{ok:true,organizationId:i.organizationId,omniqoraLocationId:i.omniqoraLocationId,haccoraLocationId:loc.data.id},201);
 }
 if(i.action==="bind_dishbee_runtime"){
   if(!secret(r,"x-omniqora-provisioning-secret","OMNIQORA_PROVISIONING_SECRET"))return json(r,{error:"forbidden"},403);
   const cn=await db.from("omniqora_connections").select("organization_id,omniqora_tenant_id,status").eq("organization_id",i.organizationId).eq("omniqora_tenant_id",i.omniqoraTenantId).maybeSingle();
   if(!cn.data||cn.data.status!=="connected")return json(r,{error:"control_plane_not_connected"},409);
   for(const mapping of i.locations){
     const loc=await db.from("locations").select("id,organization_id").eq("id",mapping.haccoraLocationId).eq("organization_id",i.organizationId).maybeSingle();
     if(!loc.data)return json(r,{error:"haccora_location_mapping_invalid"},409);
   }
   const actorId=await ensureDishbeeServiceActor(db,i.organizationId,i.locations[0].haccoraLocationId);
   const tokenHash=await sha256Hex(i.runtimeToken);
   const connection=await db.from("dishbee_runtime_connections").upsert({
     organization_id:i.organizationId,dishbee_tenant_id:i.dishbeeTenantId,
     token_hash:tokenHash,actor_user_id:actorId,status:"live",
     metadata:{configuredBy:"omniqora-saas-factory",omniqoraTenantId:i.omniqoraTenantId},
     last_error:null,updated_at:new Date().toISOString(),
   },{onConflict:"organization_id"}).select("id").single();
   if(connection.error)throw connection.error;
   const deleted=await db.from("dishbee_runtime_locations").delete().eq("connection_id",connection.data.id);
   if(deleted.error)throw deleted.error;
   const mapped=await db.from("dishbee_runtime_locations").insert(i.locations.map(mapping=>({
     connection_id:connection.data.id,organization_id:i.organizationId,
     dishbee_location_id:mapping.dishbeeLocationId,haccora_location_id:mapping.haccoraLocationId,
     active:true,
   })));
   if(mapped.error)throw mapped.error;
   await db.from("platform_audit_events").insert({
     actor_id:actorId,event_type:"dishbee_runtime_bound",
     metadata:{organization_id:i.organizationId,dishbee_tenant_id:i.dishbeeTenantId,location_count:i.locations.length,omniqora_tenant_id:i.omniqoraTenantId},
   });
   return json(r,{ok:true,status:"connected",organizationId:i.organizationId,dishbeeTenantId:i.dishbeeTenantId,actorUserId:actorId,locationCount:i.locations.length});
 }
 if(i.action==="validate_projection"){if(!secret(r,"x-omniqora-sync-secret","OMNIQORA_SYNC_SECRET"))return json(r,{error:"forbidden"},403);const cn=await db.from("omniqora_connections").select("organization_id,status").eq("omniqora_tenant_id",i.omniqoraTenantId).maybeSingle();if(!cn.data||cn.data.status==="disabled")return json(r,{error:"workspace_not_connected"},404);return json(r,{ok:true,valid:true,persisted:false,reviewRequired:true,organizationId:cn.data.organization_id,sourceProduct:i.sourceProduct,sourceEventId:i.sourceEventId,entityType:i.entityType,externalId:i.externalId,operation:i.operation,revision:i.revision});}
 if(i.action==="sync_projection"){if(!secret(r,"x-omniqora-sync-secret","OMNIQORA_SYNC_SECRET"))return json(r,{error:"forbidden"},403);const cn=await db.from("omniqora_connections").select("organization_id,status").eq("omniqora_tenant_id",i.omniqoraTenantId).maybeSingle();if(!cn.data||cn.data.status==="disabled")return json(r,{error:"workspace_not_connected"},404);const p=await db.from("omniqora_projection_inbox").select("id,source_revision").eq("organization_id",cn.data.organization_id).eq("source_product",i.sourceProduct).eq("source_event_id",i.sourceEventId).maybeSingle();if(p.data&&p.data.source_revision>=i.revision)return json(r,{ok:true,projectionId:p.data.id,idempotent:true});const vals={organization_id:cn.data.organization_id,source_product:i.sourceProduct,source_event_id:i.sourceEventId,entity_type:i.entityType,external_id:i.externalId,operation:i.operation,source_revision:i.revision,payload:i.payload,status:"received",updated_at:new Date().toISOString()};const q=p.data?db.from("omniqora_projection_inbox").update(vals).eq("id",p.data.id):db.from("omniqora_projection_inbox").insert(vals);const saved=await q.select("id").single();if(saved.error)throw saved.error;return json(r,{ok:true,projectionId:saved.data.id,reviewRequired:true},p.data?200:201);}
 if(i.action==="compliance_summary"){if(!secret(r,"x-omniqora-sync-secret","OMNIQORA_SYNC_SECRET"))return json(r,{error:"forbidden"},403);const cn=await db.from("omniqora_connections").select("organization_id,status").eq("omniqora_tenant_id",i.omniqoraTenantId).maybeSingle();if(!cn.data||cn.data.status==="disabled")return json(r,{error:"workspace_not_connected"},404);return json(r,{ok:true,organizationId:cn.data.organization_id,summary:await evidence(db,cn.data.organization_id,"connected_organization")});}
 const a=await actor(r);
 if(!["owner","manager","chef"].includes(a.role)||a.membershipStatus!=="active"||a.serviceStatus!=="active")return json(r,{error:"forbidden"},403);
 if(i.action==="status"){
   try{
     const x=await refresh(db,a.organizationId);
     return json(r,{ok:true,connected:true,countryCode:COUNTRY_CODE,mode:x.connection.mode,generatedAt:x.s.generatedAt,entitlements:x.s.entitlements??{}});
   }catch(e){
     if(e instanceof OmniqoraNotConnected)return json(r,{ok:true,connected:false,countryCode:COUNTRY_CODE,entitlements:{}});
     return json(r,{error:"omniqora_status_unavailable"},503);
   }
 }
 if(i.action==="ai_recent"){
   // The authorization map is service-only. Scope every read to the live actor and organisation.
   // Return metadata only; do not call the model provider or expose saved questions or outputs.
   const columns="omniqora_run_id,organization_id,requested_by,request_kind,status,created_at,updated_at";
   const query=()=>db.from("omniqora_ai_runs").select(columns,{count:"exact"})
     .eq("organization_id",a.organizationId).eq("requested_by",a.user.id);
   const [open,closed]=await Promise.all([
     query().in("status",["queued","running","waiting_review"]).order("created_at",{ascending:false}).order("omniqora_run_id").limit(recentRunLimit),
     query().in("status",["completed","failed","cancelled","stale"]).order("created_at",{ascending:false}).order("omniqora_run_id").limit(recentRunLimit),
   ]);
   const seen=new Set<string>();
   const project=(result:any,unresolved:boolean)=>{
     if(result.error||!Number.isSafeInteger(result.count)||result.count<0)throw new Error("review_history_unavailable");
     const rows=recentRun.array().max(recentRunLimit).parse(result.data);
     if(rows.length!==Math.min(recentRunLimit,result.count))throw new Error("review_history_incomplete");
     return rows.map(row=>{
       if(row.organization_id!==a.organizationId||row.requested_by!==a.user.id||seen.has(row.omniqora_run_id)||["queued","running","waiting_review"].includes(row.status)!==unresolved)throw new Error("review_history_scope_mismatch");
       seen.add(row.omniqora_run_id);
       return{runId:row.omniqora_run_id,kind:row.request_kind,status:row.status,createdAt:row.created_at,updatedAt:row.updated_at};
     });
   };
   const unresolved=project(open,true),recent=project(closed,false);
   return json(r,{ok:true,organizationId:a.organizationId,requestedBy:a.user.id,unresolvedCount:open.count,recentCount:closed.count,unresolved,recent,scope:"actor_visible_organization"});
 }
 if(i.action==="ai_start"){const x=await refresh(db,a.organizationId);if(!entitled(x.s,"haccora.ai-copilot"))return json(r,{error:"haccora_ai_not_entitled"},403);const ev=await evidence(a.client,a.organizationId,"actor_visible_organization");if(!ev.complete)return json(r,{error:"evidence_unavailable",reviewRequired:true},503);const out=await intelligence(x.connection,x.key,{operation:"run.start",tenantId:x.s.internalTenantId,productKey:"haccora",profile:"compliance",goal:`Haccora ${i.kind}: ${i.question}\nReturn evidence-grounded draft guidance only. Counts are limited to records visible under the authenticated actor’s access; zero is not proof of absence, and active safe methods are not verified compliance. Training records without an expiry date require human verification; they are not automatically expired, invalid or current. Cite supplied source references, identify uncertainty, require human review for any compliance-impacting recommendation, and never certify legal compliance or a hygiene rating.`,maxSteps:8,inputVersion:"haccora-gb-v1",context:{jurisdiction:COUNTRY_CODE,locale:LOCALE,evidence:ev},sourceRefs:reviewSourceRefs});const runId=uuid.parse(out?.runId),status=aiRunStatus.parse(out?.status??"queued");const saved=await db.from("omniqora_ai_runs").insert({omniqora_run_id:runId,organization_id:a.organizationId,requested_by:a.user.id,request_kind:i.kind,status}).select("omniqora_run_id").single();if(saved.error||saved.data?.omniqora_run_id!==runId)throw saved.error??new Error("run_not_recorded");return json(r,{ok:true,runId,status,inputEvidence:ev,reviewRequired:true},202);}
 const local=await db.from("omniqora_ai_runs").select("omniqora_run_id,status,completed_at").eq("omniqora_run_id",i.runId).eq("organization_id",a.organizationId).eq("requested_by",a.user.id).maybeSingle();
 if(local.error)throw local.error;
 if(!local.data)return json(r,{error:"run_not_found"},404);
 const x=await refresh(db,a.organizationId);if(!entitled(x.s,"haccora.ai-copilot"))return json(r,{error:"haccora_ai_not_entitled"},403);
 const out=await intelligence(x.connection,x.key,{operation:"run.get",tenantId:x.s.internalTenantId,productKey:"haccora",runId:i.runId});
 const returnedId=uuid.safeParse(out?.run?.id),returnedStatus=aiRunStatus.safeParse(out?.run?.status);
 if(!returnedId.success||returnedId.data!==i.runId||!returnedStatus.success)return json(r,{error:"run_response_unverified",reviewRequired:true},502);
 const display=reviewOutput.safeParse(out);
 if(!display.success)return json(r,{error:"run_response_unverified",reviewRequired:true},502);
 const st=returnedStatus.data,now=new Date().toISOString();
 const updated=await db.from("omniqora_ai_runs").update({status:st,completed_at:st==="completed"?(local.data.completed_at??now):null,updated_at:now}).eq("omniqora_run_id",i.runId).eq("organization_id",a.organizationId).eq("requested_by",a.user.id).select("omniqora_run_id").maybeSingle();
 if(updated.error||updated.data?.omniqora_run_id!==i.runId)throw updated.error??new Error("run_status_not_recorded");
 return json(r,{ok:true,...display.data,reviewRequired:true});
 }catch(e){const m=e instanceof Error?e.message:"request_failed";console.error("omniqora-platform",m);const st=m==="Unauthorized"?401:m==="body_too_large"?413:e instanceof z.ZodError||m.includes("JSON")?422:400;return json(r,{error:st===401?"unauthorized":"request_failed"},st);}});
