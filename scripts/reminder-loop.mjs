const reminderUrl = process.env.REMINDER_URL ?? "http://reklaio:3000/api/internal/deadline-reminders";
const secret = process.env.CRON_SECRET;
const intervalMs = Number(process.env.REMINDER_INTERVAL_MS ?? 3_600_000);

if (!secret) {
  console.error("CRON_SECRET is required for the reminder worker");
  process.exit(1);
}

if (!Number.isFinite(intervalMs) || intervalMs < 60_000) {
  console.error("REMINDER_INTERVAL_MS must be at least 60000");
  process.exit(1);
}

async function run() {
  try {
    const response = await fetch(reminderUrl, {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(120_000)
    });

    const body = await response.text();
    if (!response.ok) {
      throw new Error(`Reminder endpoint returned ${response.status}: ${body}`);
    }

    console.log(new Date().toISOString(), "Deadline reminder run completed", body);
  } catch (error) {
    console.error(new Date().toISOString(), "Deadline reminder run failed", error);
  }
}

const consumerNoticeUrl=process.env.CONSUMER_NOTICE_URL??new URL("/api/internal/consumer-notices",reminderUrl).toString();
let consumerRunning=false;
async function runConsumerNotices(){
  if(consumerRunning)return;
  consumerRunning=true;
  try{
    const response=await fetch(consumerNoticeUrl,{method:"POST",headers:{authorization:`Bearer ${secret}`},signal:AbortSignal.timeout(120_000)});
    if(!response.ok)throw new Error(`Consumer-notice endpoint returned ${response.status}`);
    console.log(new Date().toISOString(),"Consumer-notice outbox run completed",await response.text());
  }catch(error){
    console.error(new Date().toISOString(),"Consumer notice outbox run failed",error);
  }finally{consumerRunning=false}
}
void runConsumerNotices();
setInterval(runConsumerNotices,60_000);

await run();
setInterval(run, intervalMs);
