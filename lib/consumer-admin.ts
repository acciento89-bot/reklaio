import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { type NoticeKind, validCalendarDate } from "@/lib/consumer-rights";
import { publicUrl } from "@/lib/public-url";
import { isSameOrigin } from "@/lib/request-origin";

export async function resolveConsumerNotice(request:Request,id:string,kind:NoticeKind){
  if(!isSameOrigin(request))return NextResponse.json({error:"forbidden"},{status:403});
  const admin=await getCurrentUser();
  if(!admin)return NextResponse.redirect(publicUrl("/anmelden"),303);
  if(!isAdminUser(admin))return NextResponse.redirect(publicUrl("/dashboard"),303);
  const redirect=(key:string,message:string)=>{const target=publicUrl("/admin");target.searchParams.set(key,message);return NextResponse.redirect(target,303)};
  if(!z.uuid().safeParse(id).success)return redirect("error","Ungültige Vorgangsnummer");
  if(Number(request.headers.get("content-length")??0)>8192)return redirect("error","Angaben zu lang");
  let form:FormData;
  try { form=await request.formData() } catch { return redirect("error","Ungültige Angaben") }
  const parsed=z.object({
    identityVerified:z.literal(true),
    resolutionNote:z.string().trim().min(3).max(500),
    effectiveEndDate:z.string().refine(value=>value===""||validCalendarDate(value))
  }).safeParse({identityVerified:form.get("identityVerified")==="on",resolutionNote:form.get("resolutionNote"),effectiveEndDate:form.get("effectiveEndDate")??""});
  if(!parsed.success)return redirect("error","Identität und Vertragsbezug prüfen sowie Bearbeitung dokumentieren.");
  const client=await getDb().connect();
  try{
    await client.query("BEGIN");
    const result=kind==="withdrawal"
      ? await client.query("UPDATE withdrawal_requests SET processed_at=NOW(),processed_by=$2,resolution_note=$3 WHERE id=$1 AND processed_at IS NULL",[id,admin.id,parsed.data.resolutionNote])
      : await client.query("UPDATE cancellation_requests SET processed_at=NOW(),processed_by=$2,resolution_note=$3,effective_end_date=NULLIF($4,'')::date WHERE id=$1 AND processed_at IS NULL",[id,admin.id,parsed.data.resolutionNote,parsed.data.effectiveEndDate]);
    if(result.rowCount)await client.query("INSERT INTO admin_audit_events(admin_user_id,action,details_json) VALUES($1,$2,$3::jsonb)",[admin.id,kind==="withdrawal"?"withdrawal_processed":"cancellation_processed",JSON.stringify({noticeId:id,identityVerified:true})]);
    await client.query("COMMIT");
    return result.rowCount?redirect("notice","Manuelle Bearbeitung dokumentiert. Keine automatische Zahlungs- oder Kontoänderung."):redirect("error","Vorgang nicht offen oder nicht vorhanden.");
  }catch{await client.query("ROLLBACK").catch(()=>undefined);return redirect("error","Bearbeitung konnte nicht gespeichert werden.")}
  finally{client.release()}
}
