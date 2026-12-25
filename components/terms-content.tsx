import { legalTermsSections } from "@/lib/terms-copy";
function InlineLinks({text}:{text:string}){
 const pieces=text.split(/(\[LINK:[^\]]+\])/g);
 return <>{pieces.map((piece,index)=>piece.startsWith("[LINK:")?<a key={index} href={piece.slice(6,-1)}>{piece.slice(6,-1)}</a>:<span key={index}>{piece}</span>)}</>
}
export function TermsContent({locale}:{locale:"de"|"en"}){
 return <>{legalTermsSections(locale).map(section=><section key={section.heading}><h2>{section.heading}</h2>{section.items.map((item,index)=>item.kind==="li"?null:<p key={index}><InlineLinks text={item.text}/></p>)}{section.items.some(item=>item.kind==="li")?<ul>{section.items.filter(item=>item.kind==="li").map((item,index)=><li key={index}><InlineLinks text={item.text}/></li>)}</ul>:null}</section>)}</>
}
