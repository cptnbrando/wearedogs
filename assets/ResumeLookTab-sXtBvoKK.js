import{$ as e,$t as t,At as n,It as r,M as i,Mt as a,Nt as o,Qt as s,Rt as c,S as l,Tt as u,W as d,Z as f,_ as p,an as m,ft as h,gt as g,h as _,in as v,o as y,ot as b,tt as x,w as S,x as ee}from"./index-CmJ_T89z.js";import"./openDogsPage-BroVnfH8.js";import{t as C}from"./download-BZqsueId.js";import{t as te}from"./upload-VrdAxxaU.js";import{t as w}from"./rotate-ccw-CF39joDx.js";import{t as T}from"./ClassicSerif-C_fIzWm_.js";import{i as ne,n as re,o as ie,t as E}from"./resumeFormat-Yal2C0UZ.js";var D=`Name: Rex Barker
Contact: rex@example.com
Contact: (555) 010-0199
Contact: U.S. Citizen
Footer left: https://github.com/octocat
Footer left: https://linkedin.com/in/example
Footer right: https://dogs.red
GitHub: octocat`,O=`# Experience

Good Boy Labs | Dallas TX | Founder | July 2024 - Present
Cloud-native, serverless architecture on Cloudflare (Workers, D1, R2) in TypeScript to build social apps, hardware products, and client tools. Demo: https://dogs.red

Fetch Logistics | Tulsa OK | Senior Software Engineer | June 2021 - July 2024
Modernized legacy .NET C# apps to .NET Core with EF Core and SQL Server. Automated workflows with Azure DevOps CI/CD. Led the Agile SDLC: user stories, acceptance criteria, code reviews, and PRs.

Kennel Financial | Austin TX | Software Engineer | May 2017 - June 2021
Built Java Spring Boot microservices with JPA and Oracle behind an Angular front end. Presented designs to stakeholders, mentored three engineers, and shipped through Jenkins, Docker, and Kubernetes.`,k=`# Skills
Cloud & IaC: AWS (EC2, RDS, S3), Azure DevOps, Cloudflare, Terraform
Frontend: TypeScript, Angular, React, Svelte, Bootstrap
Backend: Java, Spring Boot, .NET Core, C#, Python, Node.js
Data: Oracle, SQL Server, PostgreSQL, JPA, EF Core
Testing & Agile: JUnit, xUnit, Pytest, Agile, SCRUM

# Education
University of the Dog Park | 2017
B.S. Computer Science`,A=`Work authorization:
Needs visa sponsorship now or later:
Citizenship:
Security clearance:
Location:
Open to relocation:
Work setting: Remote, hybrid, or on-site
Desired titles:
Desired salary minimum:
Desired salary maximum:
Desired hourly rate:
Available start date:
Notice period:
Years of experience:
Highest degree:
LinkedIn:
GitHub:
Portfolio:
Hispanic or Latino:
Race:
Gender:
Veteran status:
Disability status:
How did you hear about us: `,j=[{id:`accent`,label:`Headings`},{id:`ink`,label:`Name and job titles`},{id:`body`,label:`Paragraphs`},{id:`link`,label:`Links`}],M=[{id:`docs`,label:`Docs blue`,colors:{accent:`#2079c7`,ink:`#000000`,body:`#666666`,link:`#1155cc`}},{id:`dogs`,label:`DOGS red`,colors:{accent:`#d92332`,ink:`#111111`,body:`#555555`,link:`#c41e2d`}},{id:`forest`,label:`Forest`,colors:{accent:`#1f7a4d`,ink:`#0f1f17`,body:`#555555`,link:`#1f6f8b`}},{id:`ink`,label:`All ink`,colors:{accent:`#000000`,ink:`#000000`,body:`#333333`,link:`#000000`}}],N=M[0].colors,P=`classic-serif`,F=[{id:P,label:`Classic Serif`,note:`Merriweather and Open Sans, two columns, letter size.`,component:T}];function I(e){return F.find(t=>t.id===e)||F[0]}var L=`dogs-resume-v1`,R=400,z=`text/plain;charset=utf-8`,B=` resume.txt`,V=`resume`;function H(){return{profile:D,experience:O,sidebar:k,answers:A,jobPost:``,colors:{...N},template:P}}function U(){let e=H();try{let t=JSON.parse(localStorage.getItem(L)||`null`);return!t||typeof t!=`object`?e:{...e,...t,colors:{...e.colors,...t.colors||{}}}}catch{return e}}var W=null;function G(e){clearTimeout(W),W=setTimeout(()=>{try{localStorage.setItem(L,JSON.stringify(e))}catch{}},R)}function K(e,t){let n=new Blob([e],{type:z}),r=document.createElement(`a`);r.href=URL.createObjectURL(n),r.download=(t||V)+B,document.body.appendChild(r),r.click(),document.body.removeChild(r),setTimeout(()=>URL.revokeObjectURL(r.href),R)}function q(e){return new Promise((t,n)=>{let r=new FileReader;r.onload=()=>t(String(r.result||``)),r.onerror=()=>n(r.error),r.readAsText(e)})}var J=x(`<label class="rs-choice flex items-start gap-2 p-3 2xl:p-4"><input type="radio" name="rs-template"/> <span><span class="block font-semibold"> </span><span class="rs-muted block text-xs 2xl:text-sm"> </span></span></label>`),ae=x(`<button type="button" class="rs-btn"><span class="rs-swatch" aria-hidden="true"></span> </button>`),oe=x(`<label class="rs-choice flex items-center justify-between gap-2 px-3 py-2"><span> </span> <input class="rs-color" type="color"/></label>`),se=x(`<div class="flex flex-col gap-4 md:gap-5 2xl:gap-8"><fieldset class="flex flex-col gap-2"><legend class="rs-label mb-1.5">Template</legend> <!> <p class="rs-muted text-xs 2xl:text-sm">More designs are coming, including ones other people share. Your text stays the same when you switch.</p></fieldset> <fieldset class="flex flex-col gap-2"><legend class="rs-label mb-1.5">Colours</legend> <div class="flex flex-wrap gap-2"></div> <div class="grid grid-cols-2 gap-2 sm:grid-cols-1 md:grid-cols-2 2xl:gap-4"></div></fieldset> <fieldset class="flex flex-col gap-2"><legend class="rs-label mb-1.5">Backup</legend> <p class="rs-muted text-xs 2xl:text-sm">Your resume lives in this browser only. Save it as a .txt to keep a copy or move it to another device.</p> <div class="flex flex-wrap gap-2"><button type="button" class="rs-btn"><!> Save .txt</button> <button type="button" class="rs-btn"><!> Load .txt</button> <input class="hidden" type="file" accept=".txt,text/plain"/> <button type="button" class="rs-btn rs-btn-danger"><!> Start over</button></div></fieldset></div>`);function Y(x,T){t(T,!1);let D=[],O=y(T,`state`,12),k=y(T,`onSay`,8),A=r();function N(e){O(O().colors={...e.colors},!0)}function P(){K(re(O())+`

=== ANSWERS ===
`+O().answers,ne(O().profile).name)}async function I(e){let t=e.target.files&&e.target.files[0];if(e.target.value=``,!t)return;let n=ie(await q(t)),r=E.concat(`answers`).filter(e=>n[e]);if(!r.length)return k()(`That file has no resume sections in it.`);r.forEach(e=>O(O()[e]=n[e],!0)),O(O()),k()(`Loaded the backup.`)}function L(){window.confirm(`Replace everything with the sample resume? Save a backup first if you want this one.`)&&(O(H()),k()(`Started over from the sample.`))}_();var R=se(),z=n(R),B=o(n(z),2);d(B,1,()=>F,e=>e.id,(t,r)=>{var i=J(),s=n(i);S(s);var c,l=o(s,2),d=n(l),p=a(d,!0),_=o(d),v=a(_,!0);m(l),m(i),u(()=>{c!==(c=(h(r),g(()=>h(r).id)))&&(s.value=(s.__value=c)??``),f(p,(h(r),g(()=>h(r).label))),f(v,(h(r),g(()=>h(r).note)))}),ee(D,[],s,()=>(h(r),g(()=>h(r).id),O().template),e=>O(O().template=e,!0)),e(t,i)}),v(2),m(z);var V=o(z,2),U=o(n(V),2);d(U,5,()=>M,e=>e.id,(t,r)=>{var a=ae(),s=n(a);let c;var l=o(s,1,!0);m(a),u(()=>{c=i(s,``,c,{background:(h(r),g(()=>h(r).colors.accent))}),f(l,(h(r),g(()=>h(r).label)))}),b(`click`,a,()=>N(h(r))),e(t,a)}),m(U);var W=o(U,2);d(W,5,()=>j,e=>e.id,(t,r)=>{var i=oe(),s=n(i),c=a(s,!0),d=o(s,2);S(d),m(i),u(()=>f(c,(h(r),g(()=>h(r).label)))),l(d,()=>O().colors[h(r).id],e=>O(O().colors[h(r).id]=e,!0)),e(t,i)}),m(W),m(V);var G=o(V,2),Y=o(n(G),4),X=n(Y),ce=n(X);C(ce,{size:16,"aria-hidden":`true`}),v(),m(X);var Z=o(X,2),le=n(Z);te(le,{size:16,"aria-hidden":`true`}),v(),m(Z);var Q=o(Z,2);p(Q,e=>c(A,e),()=>h(A));var $=o(Q,2),ue=n($);w(ue,{size:16,"aria-hidden":`true`}),v(),m($),m(Y),m(G),m(R),b(`click`,X,P),b(`click`,Z,()=>h(A).click()),b(`change`,Q,I),b(`click`,$,L),e(x,R),s()}export{Y as default,G as n,I as r,U as t};