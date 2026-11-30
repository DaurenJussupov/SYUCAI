// Apply the wildcard group's longest matching path rule, including end anchors.
export function robotsAllows(text,path){
 const rules=text.split(/\r?\n/).map(line=>line.match(/^(Allow|Disallow):\s*(\S+)/i)).filter(Boolean).map(([,kind,pattern])=>({allow:kind.toLowerCase()==='allow',length:pattern.replace(/[$*]/g,'').length,regex:new RegExp('^'+pattern.split('*').map(part=>part.replace(/[.+?^${}()|[\]\\]/g,'\\$&')).join('.*').replace(/\\\$$/,'$'))})).filter(rule=>rule.regex.test(path)).sort((a,b)=>b.length-a.length||Number(b.allow)-Number(a.allow));
 return rules[0]?.allow??true;
}
