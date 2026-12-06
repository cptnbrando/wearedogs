import{n as e}from"./resumeFormat-Yal2C0UZ.js";var t=`Tailor my one-page resume to the job post below.

Rules:
- Reply with the whole resume in exactly the same plain-text format, inside one code block, keeping the three "=== NAME ===" marker lines.
- Keep every employer, place, title, date, school, degree and link exactly as written. Never invent jobs, dates, degrees or numbers.
- Keep the "Org | Place | Title | Dates" lines and the "# Heading" lines unchanged.
- Rewrite each job paragraph and the "Label: items" skill lines so the job post's must-have and preferred keywords appear where they are true for me, most important first.
- Each keyword should appear at least twice: once in a job paragraph and once in the skills.
- Stay within the character limits below. The page holds exactly this much text; going over pushes the resume onto a second page.
- Plain text only: no bold, no bullets, no markdown inside the code block.`,n=e=>`\nThe page is already ${e} line(s) too long: cut at least that much while rewriting.`;function r(r,i,a){let o=a.items.map(e=>`- ${e.label}: at most ${e.capacity} characters`).join(`
`),s=i.trim()||`(No job post given: tighten the wording and keep the strongest keywords.)`;return[t,``,`Character limits:`,o,a.overLines?n(a.overLines):``,``,`JOB POST:`,`"""`,s,`"""`,``,`MY RESUME:`,"```",e(r),"```"].join(`
`)}function i(e){return e.split(/\r?\n/).map(e=>{let t=e.indexOf(`:`);return t<1?null:{question:e.slice(0,t).trim(),answer:e.slice(t+1).trim()}}).filter(Boolean)}export{i as n,r as t};