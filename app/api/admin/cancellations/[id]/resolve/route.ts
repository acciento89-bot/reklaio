import { resolveConsumerNotice } from "@/lib/consumer-admin";
export const runtime="nodejs";
export async function POST(request:Request,context:{params:Promise<{id:string}>}){
 const {id}=await context.params;
 return resolveConsumerNotice(request,id,"cancellation");
}
