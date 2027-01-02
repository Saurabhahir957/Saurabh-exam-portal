export function parseRubric(rubric:string,max:number){
  const parts=[...rubric.matchAll(/(?:^|[,;\n])\s*(\d+(?:\.\d+)?)\s*marks?\s+(?:for\s+)?([^;\n,]+)(?=[;,\n]|$)/gi)]
    .map(m=>({marks:Number(m[1]),text:m[2].trim().replace(/\.$/,'')}));
  return parts.length && parts.every(p=>p.marks>0)&&parts.reduce((sum,p)=>sum+p.marks,0)<=max+0.0001?parts:[];
}
