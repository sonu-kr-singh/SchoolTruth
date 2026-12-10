const BASE=import.meta.env.VITE_API_URL||"http://localhost:4000/api";
export function token(){return localStorage.getItem("st_token")}
export async function api(path,options={}){
 const headers={...(options.headers||{})};
 if(token())headers.Authorization=`Bearer ${token()}`;
 if(options.body && !(options.body instanceof FormData))headers["Content-Type"]="application/json";
 const res=await fetch(`${BASE}${path}`,{...options,headers});
 const data=await res.json().catch(()=>({}));
 if(!res.ok)throw new Error(data.error||"Request failed");
 return data;
}
export const asset=(url)=>url?.startsWith("http")?url:`${BASE.replace("/api","")}${url||""}`;
