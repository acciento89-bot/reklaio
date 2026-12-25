// Canonical single ASCII mailbox; never pass display names, recipient lists or groups to SMTP.
export function canonicalMailbox(input:unknown):string|null {
 if(typeof input!=="string")return null;
 const value=input.trim().toLowerCase();
 if(value.length>254||!/^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+@[a-z0-9.-]+$/.test(value))return null;
 const [local,domain]=value.split("@");
 if(local.length>64||local.startsWith(".")||local.endsWith(".")||local.includes(".."))return null;
 const labels=domain.split(".");
 if(labels.length<2||labels.some(label=>!label||label.length>63||!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)))return null;
 return value;
}
