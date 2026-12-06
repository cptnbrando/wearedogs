/**
 * What a first visit starts with: a made-up resume that shows every part of the
 * format, the application questions forms keep asking, and the colour presets.
 * Nobody's real details live here; each person's own text stays on their device.
 */

export const SAMPLE_PROFILE = `Name: Rex Barker
Contact: rex@example.com
Contact: (555) 010-0199
Contact: U.S. Citizen
Footer left: https://github.com/octocat
Footer left: https://linkedin.com/in/example
Footer right: https://dogs.red
GitHub: octocat`;

export const SAMPLE_EXPERIENCE = `# Experience

Good Boy Labs | Dallas TX | Founder | July 2024 - Present
Cloud-native, serverless architecture on Cloudflare (Workers, D1, R2) in TypeScript to build social apps, hardware products, and client tools. Demo: https://dogs.red

Fetch Logistics | Tulsa OK | Senior Software Engineer | June 2021 - July 2024
Modernized legacy .NET C# apps to .NET Core with EF Core and SQL Server. Automated workflows with Azure DevOps CI/CD. Led the Agile SDLC: user stories, acceptance criteria, code reviews, and PRs.

Kennel Financial | Austin TX | Software Engineer | May 2017 - June 2021
Built Java Spring Boot microservices with JPA and Oracle behind an Angular front end. Presented designs to stakeholders, mentored three engineers, and shipped through Jenkins, Docker, and Kubernetes.`;

export const SAMPLE_SIDEBAR = `# Skills
Cloud & IaC: AWS (EC2, RDS, S3), Azure DevOps, Cloudflare, Terraform
Frontend: TypeScript, Angular, React, Svelte, Bootstrap
Backend: Java, Spring Boot, .NET Core, C#, Python, Node.js
Data: Oracle, SQL Server, PostgreSQL, JPA, EF Core
Testing & Agile: JUnit, xUnit, Pytest, Agile, SCRUM

# Education
University of the Dog Park | 2017
B.S. Computer Science`;

/**
 * The questions job applications ask again and again. Answers are filled in by
 * the person; each line becomes a tap-to-copy row on the Apply tab.
 */
export const SAMPLE_ANSWERS = `Work authorization:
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
How did you hear about us: `;

/** Colour slots every template draws with. */
export const COLOR_FIELDS = [
  { id: "accent", label: "Headings" },
  { id: "ink", label: "Name and job titles" },
  { id: "body", label: "Paragraphs" },
  { id: "link", label: "Links" },
];

/** The look of the original document, plus a few alternatives that print well. */
export const COLOR_PRESETS = [
  { id: "docs", label: "Docs blue", colors: { accent: "#2079c7", ink: "#000000", body: "#666666", link: "#1155cc" } },
  { id: "dogs", label: "DOGS red", colors: { accent: "#d92332", ink: "#111111", body: "#555555", link: "#c41e2d" } },
  { id: "forest", label: "Forest", colors: { accent: "#1f7a4d", ink: "#0f1f17", body: "#555555", link: "#1f6f8b" } },
  { id: "ink", label: "All ink", colors: { accent: "#000000", ink: "#000000", body: "#333333", link: "#000000" } },
];

export const DEFAULT_COLORS = COLOR_PRESETS[0].colors;
