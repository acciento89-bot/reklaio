export function isSameOrigin(request:Request) {
  const origin=request.headers.get("origin");
  const base=new URL(process.env.BASE_URL??"https://reklaio.de");
  const allowed=new Set([base.origin]);
  // The checked-in Caddy config exposes both owned hosts to this same app.
  // Never derive trusted origins from Host or X-Forwarded-Host.
  if(base.protocol==="https:"&&!base.port&&["reklaio.de","www.reklaio.de"].includes(base.hostname)){
    allowed.add("https://reklaio.de");
    allowed.add("https://www.reklaio.de");
  }
  return origin!==null && allowed.has(origin) &&
    !["cross-site","none"].includes(request.headers.get("sec-fetch-site")??"");
}
