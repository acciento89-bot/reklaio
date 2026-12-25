import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdminUser } from "@/lib/admin";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { type NoticeKind, validCalendarDate } from "@/lib/consumer-rights";
import { publicUrl } from "@/lib/public-url";
import { isSameOrigin } from "@/lib/request-origin";
import { canonicalMailbox } from "@/lib/single-mailbox";
import { processConsumerOutbox } from "@/lib/consumer-outbox";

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
    effectiveEndDate:z.string().refine(value=>value===""||validCalendarDate(value)),
    verifiedRecipient:z.string().max(254),
    verifiedContractReference:z.string().trim().max(240).refine(value=>!/[\r\n\x00]/.test(value))
  }).safeParse({identityVerified:form.get("identityVerified")==="on",resolutionNote:form.get("resolutionNote"),effectiveEndDate:form.get("effectiveEndDate")??"",verifiedRecipient:form.get("verifiedRecipient")??"",verifiedContractReference:form.get("verifiedContractReference")??""});
  if(!parsed.success)return redirect("error","Identität und Vertragsbezug prüfen sowie Bearbeitung dokumentieren.");
  const data=parsed.data;
  const recipient=canonicalMailbox(data.verifiedRecipient);
  if(kind==="cancellation"&&(!data.effectiveEndDate||!recipient||data.verifiedContractReference.length<3))
    return redirect("error","Kündigung bleibt offen: tatsächliches Vertragsende, geprüfte Vertragsreferenz und verifizierte einzelne Empfängeradresse sind erforderlich.");
  const client=await getDb().connect();
  let completionId:string|undefined;
  let changed=false;
  try{
    await client.query("BEGIN");
    if(kind==="withdrawal"){
      const result=await client.query("UPDATE withdrawal_requests SET processed_at=NOW(),processed_by=$2,resolution_note=$3 WHERE id=$1 AND processed_at IS NULL",[id,admin.id,data.resolutionNote]);
      changed=Boolean(result.rowCount);
    }else{
      const result=await client.query<{locale:string;processed_at:Date}>("UPDATE cancellation_requests SET processed_at=NOW(),reviewed_at=NOW(),processed_by=$2,resolution_note=$3,effective_end_date=$4::date,verified_recipient=$5,verified_contract_reference=$6 WHERE id=$1 AND processed_at IS NULL RETURNING locale,processed_at",[id,admin.id,data.resolutionNote,data.effectiveEndDate,recipient,data.verifiedContractReference]);
      changed=Boolean(result.rowCount);
      if(result.rows[0]){
        const record=result.rows[0]; const en=record.locale==="en";
        const title=en?"Reklaio – confirmation of effective contract end":"Reklaio – Bestätigung des tatsächlichen Vertragsendes";
        const text=[title,(en?"Reference: ":"Vorgangsnummer: ")+id,(en?"Verified contract: ":"Geprüfter Vertrag: ")+data.verifiedContractReference,(en?"Effective contract end: ":"Wirksames Vertragsende: ")+data.effectiveEndDate,(en?"Determined at (UTC): ":"Festgestellt am (UTC): ")+record.processed_at.toISOString(),en?"Following identity and contract verification, we confirm the effective end date stated above.":"Nach Identitäts- und Vertragsprüfung bestätigen wir das oben genannte tatsächliche Vertragsende.","Reklaio · Kamilunavo"].join("\n");
        const outbox=await client.query<{id:string}>("INSERT INTO consumer_notice_outbox(cancellation_id,audience,recipient,subject,message_text) VALUES($1,'completion',$2,$3,$4) RETURNING id",[id,recipient,title,text]);
        completionId=outbox.rows[0].id;
      }
    }
    if(changed)await client.query("INSERT INTO admin_audit_events(admin_user_id,action,details_json) VALUES($1,$2,$3::jsonb)",[admin.id,kind==="withdrawal"?"withdrawal_processed":"cancellation_processed",JSON.stringify({noticeId:id,identityVerified:true})]);
    await client.query("COMMIT");
  }catch{await client.query("ROLLBACK").catch(()=>undefined);return redirect("error","Bearbeitung konnte nicht gespeichert werden.")}
  finally{client.release()}
  if(completionId)await processConsumerOutbox([completionId]).catch(()=>undefined);
  return changed?redirect("notice","Manuelle Bearbeitung dokumentiert. Abschlussbestätigung gespeichert und zur Zustellung eingeplant. Keine automatische Zahlungs- oder Kontoänderung."):redirect("error","Vorgang nicht offen oder nicht vorhanden.");
}
