import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/pool.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrgScope } from '../middleware/requireOrgScope.js';
import { requirePermission } from '../middleware/requirePermission.js';
import { requirePlatformAdmin, requirePlatformOrganisationScope } from '../middleware/requirePlatformOrganisationScope.js';

export const deviceFleetRouter = Router();
deviceFleetRouter.use(authenticate, requireOrgScope);
const org=(req:any)=>(req.deviceOrganisationId??req.auth.organisationId) as string;
const uuid=z.string().uuid();
const fail=(res:any,code:string,message:string,status=400)=>res.status(status).json({error:{code,message}});

deviceFleetRouter.get('/devices/fleet',requirePermission('device:fleet:read'),async(req:any,res:any)=>{
 const r=await pool.query(`SELECT d.id,d.device_name,d.platform,d.status,d.key_fingerprint,d.assigned_outlet_id,o.name AS outlet_name,
 d.last_attested_at,d.last_seen_at,d.last_command_at,d.created_at,
 (SELECT h.health_status FROM p580_device_health_events h WHERE h.device_id=d.id AND h.organisation_id=d.organisation_id ORDER BY h.reported_at DESC LIMIT 1) AS health_status,
 (SELECT h.queue_depth FROM p580_device_health_events h WHERE h.device_id=d.id AND h.organisation_id=d.organisation_id ORDER BY h.reported_at DESC LIMIT 1) AS queue_depth
 FROM pos_devices d LEFT JOIN outlets o ON o.id=d.assigned_outlet_id AND o.organisation_id=d.organisation_id
 WHERE d.organisation_id=$1 ORDER BY d.created_at DESC LIMIT 500`,[org(req)]);
 res.json({data:r.rows,security:{offlineFinancialPosting:'DISABLED',remoteCommands:['FORCE_SYNC','CONFIG_REFRESH','LOCK_SESSION']}});
});

deviceFleetRouter.get('/devices/outlets',requirePermission('device:fleet:read'),async(req:any,res:any)=>{
 const r=await pool.query('SELECT id,name,status FROM outlets WHERE organisation_id=$1 ORDER BY name',[org(req)]);
 res.json({data:r.rows});
});

deviceFleetRouter.get('/devices/platform/fleet',requirePermission('device:fleet:read'),async(req:any,res:any)=>{
 if(!req.auth.isPlatformAdmin)return fail(res,'PLATFORM_ADMIN_REQUIRED','Platform administrator access is required',403);
 const r=await pool.query(`SELECT d.id,d.organisation_id,o.display_name AS organisation_name,d.device_name,d.platform,d.status,d.key_fingerprint,d.assigned_outlet_id,l.name AS outlet_name,
 d.last_attested_at,d.last_seen_at,d.last_command_at,d.created_at,
 (SELECT h.health_status FROM p580_device_health_events h WHERE h.device_id=d.id AND h.organisation_id=d.organisation_id ORDER BY h.reported_at DESC LIMIT 1) AS health_status,
 (SELECT h.queue_depth FROM p580_device_health_events h WHERE h.device_id=d.id AND h.organisation_id=d.organisation_id ORDER BY h.reported_at DESC LIMIT 1) AS queue_depth
 FROM pos_devices d JOIN organisations o ON o.id=d.organisation_id
 LEFT JOIN outlets l ON l.id=d.assigned_outlet_id AND l.organisation_id=d.organisation_id
 WHERE o.organisation_type<>'PLATFORM' ORDER BY d.created_at DESC LIMIT 1000`);
 res.json({data:r.rows,management:'PLATFORM_ADMIN_TENANT_SCOPED_MUTATIONS',offlineFinancialPosting:'DISABLED'});
});

deviceFleetRouter.get('/devices/platform/organisations',requirePermission('device:fleet:read'),requirePlatformAdmin,async(_req:any,res:any)=>{
 const r=await pool.query("SELECT id,display_name,status FROM organisations WHERE organisation_type<>'PLATFORM' ORDER BY display_name LIMIT 1000");
 res.json({data:r.rows});
});

deviceFleetRouter.get('/devices/platform/organisations/:organisationId/outlets',requirePermission('device:fleet:read'),requirePlatformOrganisationScope,async(req:any,res:any)=>{
 const r=await pool.query('SELECT id,name,status FROM outlets WHERE organisation_id=$1 ORDER BY name',[org(req)]);
 res.json({data:r.rows});
});

const bindDevice=async(req:any,res:any)=>{
 if(!uuid.safeParse(req.params.deviceId).success)return fail(res,'INVALID_DEVICE_ID','Invalid device ID');
 const p=z.object({outletId:uuid,reason:z.string().trim().min(8).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:p.error.flatten()});
 const c=await pool.connect();try{await c.query('BEGIN');
 const d=await c.query('SELECT id,status,assigned_outlet_id FROM pos_devices WHERE id=$1 AND organisation_id=$2 FOR UPDATE',[req.params.deviceId,org(req)]);
 const o=await c.query('SELECT id FROM outlets WHERE id=$1 AND organisation_id=$2',[p.data.outletId,org(req)]);
 if(!d.rowCount||!o.rowCount){await c.query('ROLLBACK');return fail(res,'DEVICE_OR_OUTLET_NOT_FOUND','Device or outlet is not in this organisation',404);}
 if(d.rows[0].status!=='TRUSTED'){await c.query('ROLLBACK');return fail(res,'DEVICE_NOT_TRUSTED','Only trusted devices can be assigned to an outlet',409);}
 await c.query("UPDATE p641_device_outlet_bindings SET binding_status='RELEASED',released_by=$3,released_at=NOW() WHERE device_id=$1 AND organisation_id=$2 AND binding_status='ACTIVE'",[req.params.deviceId,org(req),req.auth.userId]);
 const b=await c.query("INSERT INTO p641_device_outlet_bindings(organisation_id,device_id,outlet_id,binding_status,bound_by) VALUES($1,$2,$3,'ACTIVE',$4) RETURNING id,outlet_id,bound_at",[org(req),req.params.deviceId,p.data.outletId,req.auth.userId]);
 await c.query('UPDATE pos_devices SET assigned_outlet_id=$2,updated_at=NOW() WHERE id=$1',[req.params.deviceId,p.data.outletId]);
 await c.query("INSERT INTO p641_device_audit_events(organisation_id,device_id,event_type,actor_user_id,event_data) VALUES($1,$2,'OUTLET_BOUND',$3,$4::jsonb)",[org(req),req.params.deviceId,req.auth.userId,JSON.stringify({outletId:p.data.outletId,reason:p.data.reason})]);
 await c.query('COMMIT');res.status(201).json({data:b.rows[0]});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
};
deviceFleetRouter.post('/devices/:deviceId/bind-outlet',requirePermission('device:fleet:manage'),bindDevice);
deviceFleetRouter.post('/devices/platform/organisations/:organisationId/devices/:deviceId/bind-outlet',requirePermission('device:fleet:manage'),requirePlatformOrganisationScope,bindDevice);

const unbindDevice=async(req:any,res:any)=>{
 if(!uuid.safeParse(req.params.deviceId).success)return fail(res,'INVALID_DEVICE_ID','Invalid device ID');
 const p=z.object({reason:z.string().trim().min(8).max(500)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:p.error.flatten()});
 const c=await pool.connect();try{await c.query('BEGIN');
 const d=await c.query('SELECT id,assigned_outlet_id FROM pos_devices WHERE id=$1 AND organisation_id=$2 FOR UPDATE',[req.params.deviceId,org(req)]);
 if(!d.rowCount){await c.query('ROLLBACK');return fail(res,'DEVICE_NOT_FOUND','Device not found',404);}
 if(!d.rows[0].assigned_outlet_id){await c.query('ROLLBACK');return fail(res,'DEVICE_NOT_BOUND','Device has no active outlet binding',409);}
 await c.query("UPDATE p641_device_outlet_bindings SET binding_status='RELEASED',released_by=$3,released_at=NOW() WHERE device_id=$1 AND organisation_id=$2 AND binding_status='ACTIVE'",[req.params.deviceId,org(req),req.auth.userId]);
 await c.query('UPDATE pos_devices SET assigned_outlet_id=NULL,updated_at=NOW() WHERE id=$1 AND organisation_id=$2',[req.params.deviceId,org(req)]);
 await c.query("INSERT INTO p641_device_audit_events(organisation_id,device_id,event_type,actor_user_id,event_data) VALUES($1,$2,'OUTLET_UNBOUND',$3,$4::jsonb)",[org(req),req.params.deviceId,req.auth.userId,JSON.stringify({outletId:d.rows[0].assigned_outlet_id,reason:p.data.reason})]);
 await c.query('COMMIT');res.json({data:{deviceId:req.params.deviceId,bindingStatus:'RELEASED'}});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
};
deviceFleetRouter.delete('/devices/:deviceId/bind-outlet',requirePermission('device:fleet:manage'),unbindDevice);
deviceFleetRouter.delete('/devices/platform/organisations/:organisationId/devices/:deviceId/bind-outlet',requirePermission('device:fleet:manage'),requirePlatformOrganisationScope,unbindDevice);

const listBindings=async(req:any,res:any)=>{
 if(!uuid.safeParse(req.params.deviceId).success)return fail(res,'INVALID_DEVICE_ID','Invalid device ID');
 const r=await pool.query(`SELECT b.id,b.outlet_id,o.name AS outlet_name,b.binding_status,b.bound_at,b.released_at,
  u.display_name AS bound_by_name,ru.display_name AS released_by_name
  FROM p641_device_outlet_bindings b JOIN pos_devices d ON d.id=b.device_id AND d.organisation_id=b.organisation_id
  JOIN outlets o ON o.id=b.outlet_id AND o.organisation_id=b.organisation_id
  JOIN users u ON u.id=b.bound_by LEFT JOIN users ru ON ru.id=b.released_by
  WHERE b.device_id=$1 AND b.organisation_id=$2 ORDER BY b.bound_at DESC LIMIT 100`,[req.params.deviceId,org(req)]);
 res.json({data:r.rows});
};
deviceFleetRouter.get('/devices/:deviceId/bindings',requirePermission('device:fleet:read'),listBindings);
deviceFleetRouter.get('/devices/platform/organisations/:organisationId/devices/:deviceId/bindings',requirePermission('device:fleet:read'),requirePlatformOrganisationScope,listBindings);

const listDeviceAudit=async(req:any,res:any)=>{
 if(!uuid.safeParse(req.params.deviceId).success)return fail(res,'INVALID_DEVICE_ID','Invalid device ID');
 const r=await pool.query(`SELECT a.id,a.event_type,a.event_data,a.created_at,u.display_name AS actor_name
  FROM p641_device_audit_events a JOIN pos_devices d ON d.id=a.device_id AND d.organisation_id=a.organisation_id
  LEFT JOIN users u ON u.id=a.actor_user_id WHERE a.device_id=$1 AND a.organisation_id=$2
  ORDER BY a.created_at DESC LIMIT 200`,[req.params.deviceId,org(req)]);
 res.json({data:r.rows});
};
deviceFleetRouter.get('/devices/:deviceId/audit',requirePermission('device:fleet:read'),listDeviceAudit);
deviceFleetRouter.get('/devices/platform/organisations/:organisationId/devices/:deviceId/audit',requirePermission('device:fleet:read'),requirePlatformOrganisationScope,listDeviceAudit);

const queueCommand=async(req:any,res:any)=>{
 if(!uuid.safeParse(req.params.deviceId).success)return fail(res,'INVALID_DEVICE_ID','Invalid device ID');
 const p=z.object({commandType:z.enum(['FORCE_SYNC','CONFIG_REFRESH','LOCK_SESSION']),reason:z.string().trim().min(8).max(500),expiresInMinutes:z.number().int().min(1).max(1440).default(60)}).safeParse(req.body);if(!p.success)return res.status(400).json({error:p.error.flatten()});
 const c=await pool.connect();try{await c.query('BEGIN');const d=await c.query("SELECT id,status FROM pos_devices WHERE id=$1 AND organisation_id=$2 FOR UPDATE",[req.params.deviceId,org(req)]);
 if(!d.rowCount){await c.query('ROLLBACK');return fail(res,'DEVICE_NOT_FOUND','Device not found',404);}if(d.rows[0].status!=='TRUSTED'){await c.query('ROLLBACK');return fail(res,'DEVICE_NOT_TRUSTED','Commands can only be queued for trusted devices',409);}
 const r=await c.query(`INSERT INTO p641_device_commands(organisation_id,device_id,command_type,reason,created_by,expires_at)
 VALUES($1,$2,$3,$4,$5,NOW()+($6::text||' minutes')::interval) RETURNING id,command_type,status,created_at,expires_at`,[org(req),req.params.deviceId,p.data.commandType,p.data.reason,req.auth.userId,p.data.expiresInMinutes]);
 await c.query('UPDATE pos_devices SET last_command_at=NOW() WHERE id=$1',[req.params.deviceId]);
 await c.query("INSERT INTO p641_device_audit_events(organisation_id,device_id,event_type,actor_user_id,event_data) VALUES($1,$2,'COMMAND_QUEUED',$3,$4::jsonb)",[org(req),req.params.deviceId,req.auth.userId,JSON.stringify({commandId:r.rows[0].id,commandType:p.data.commandType,reason:p.data.reason})]);await c.query('COMMIT');res.status(201).json({data:r.rows[0],delivery:'QUEUED_NOT_CONFIRMED'});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
};
deviceFleetRouter.post('/devices/:deviceId/commands',requirePermission('device:fleet:manage'),queueCommand);
deviceFleetRouter.post('/devices/platform/organisations/:organisationId/devices/:deviceId/commands',requirePermission('device:fleet:manage'),requirePlatformOrganisationScope,queueCommand);

const listCommands=async(req:any,res:any)=>{
 if(!uuid.safeParse(req.params.deviceId).success)return fail(res,'INVALID_DEVICE_ID','Invalid device ID');
 const c=await pool.connect();try{await c.query('BEGIN');
 const expired=await c.query(`UPDATE p641_device_commands SET status='EXPIRED'
  WHERE organisation_id=$1 AND device_id=$2 AND status='PENDING' AND expires_at<=NOW()
  RETURNING id,command_type`,[org(req),req.params.deviceId]);
 for(const command of expired.rows)await c.query("INSERT INTO p641_device_audit_events(organisation_id,device_id,event_type,actor_user_id,event_data) VALUES($1,$2,'COMMAND_EXPIRED',$3,$4::jsonb)",[org(req),req.params.deviceId,req.auth.userId,JSON.stringify({commandId:command.id,commandType:command.command_type})]);
 const q=await c.query(`SELECT id,command_type,status,reason,created_at,expires_at,acknowledged_at,result_code,result_detail FROM p641_device_commands WHERE organisation_id=$1 AND device_id=$2 ORDER BY created_at DESC LIMIT 100`,[org(req),req.params.deviceId]);
 await c.query('COMMIT');res.json({data:q.rows});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
};
deviceFleetRouter.get('/devices/:deviceId/commands',requirePermission('device:fleet:read'),listCommands);
deviceFleetRouter.get('/devices/platform/organisations/:organisationId/devices/:deviceId/commands',requirePermission('device:fleet:read'),requirePlatformOrganisationScope,listCommands);

deviceFleetRouter.post('/devices/:deviceId/commands/:commandId/acknowledge',requirePermission('device:fleet:manage'),async(req:any,res:any)=>{
 if(!uuid.safeParse(req.params.deviceId).success||!uuid.safeParse(req.params.commandId).success)return fail(res,'INVALID_ID','Invalid device or command ID');
 const p=z.object({result:z.enum(['ACKNOWLEDGED','FAILED']),resultCode:z.string().trim().min(1).max(80),detail:z.string().trim().max(1000).optional()}).safeParse(req.body);if(!p.success)return res.status(400).json({error:p.error.flatten()});
 const c=await pool.connect();try{await c.query('BEGIN');
 const r=await c.query(`UPDATE p641_device_commands SET status=$4,acknowledged_at=NOW(),acknowledged_by=$5,result_code=$6,result_detail=$7
 WHERE id=$1 AND device_id=$2 AND organisation_id=$3 AND status='PENDING' AND expires_at>NOW() RETURNING id,status,acknowledged_at`,[req.params.commandId,req.params.deviceId,org(req),p.data.result,req.auth.userId,p.data.resultCode,p.data.detail??null]);
 if(!r.rowCount){await c.query('ROLLBACK');return fail(res,'COMMAND_NOT_PENDING','Command is absent, expired or already acknowledged',409);}
 await c.query("INSERT INTO p641_device_audit_events(organisation_id,device_id,event_type,actor_user_id,event_data) VALUES($1,$2,'COMMAND_ACKNOWLEDGED',$3,$4::jsonb)",[org(req),req.params.deviceId,req.auth.userId,JSON.stringify({commandId:req.params.commandId,result:p.data.result,resultCode:p.data.resultCode,acknowledgementType:'ADMINISTRATIVE_NOT_DEVICE_VERIFIED'})]);
 await c.query('COMMIT');res.json({data:r.rows[0],acknowledgementType:'ADMINISTRATIVE_NOT_DEVICE_VERIFIED'});
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
});
