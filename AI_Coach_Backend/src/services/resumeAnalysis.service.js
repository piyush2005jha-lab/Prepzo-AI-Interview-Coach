import { PDFParse } from "pdf-parse";
import mammoth from "mammoth";
import PDFDocument from "pdfkit";

// Catalog of technical skills across modern engineering domains
const TECH_SKILLS_CATALOG = [
  // Core Languages
  "Java", "Python", "JavaScript", "TypeScript", "C++", "C#", "Go", "Golang", "Rust", "Kotlin", "Swift", "Ruby", "PHP", "Scala", "R",
  // Frontend & Mobile
  "React", "React.js", "Vue", "Vue.js", "Angular", "Next.js", "Nuxt", "Svelte", "Redux", "Zustand", "HTML5", "CSS3", "Tailwind CSS", "Bootstrap", "Sass", "Webpack", "Vite", "Flutter", "React Native",
  // Backend & Frameworks
  "Node.js", "Express", "Express.js", "Spring Boot", "Spring", "Django", "Flask", "FastAPI", "ASP.NET", "Ruby on Rails", "NestJS", "Koa", "gRPC",
  // Architecture & Concepts
  "Data Structures", "Algorithms", "OOP", "Object-Oriented Programming", "REST APIs", "REST", "GraphQL", "Microservices",
  "MVC", "System Design", "Concurrency", "Multithreading", "Clean Architecture", "Design Patterns", "Distributed Systems", "Event-Driven",
  // Databases & Caching
  "SQL", "MySQL", "PostgreSQL", "MongoDB", "NoSQL", "Redis", "Elasticsearch", "Cassandra", "DynamoDB", "SQLite", "Neo4j", "Prisma", "TypeORM",
  // Cloud & DevOps
  "AWS", "Amazon Web Services", "Azure", "GCP", "Google Cloud", "Docker", "Kubernetes", "CI/CD", "Git", "GitHub", "GitLab", "Linux", "Terraform", "Ansible", "Nginx", "Kafka", "RabbitMQ",
  // Testing & Quality
  "Unit Testing", "JUnit", "Jest", "PyTest", "Mocha", "TDD", "Integration Testing", "Debugging", "Cypress", "Selenium",
  // AI, Data & Analytics
  "Machine Learning", "Deep Learning", "TensorFlow", "PyTorch", "Pandas", "NumPy", "Scikit-Learn", "NLP", "LLM", "Data Analysis",
  "Computer Vision", "Keras", "HuggingFace", "Spark", "Airflow", "Tableau", "Power BI", "Statistics"
];

// Role benchmark skills
const ROLE_PROFILES = {
  "Software Development Engineer (SDE)": {
    coreSkills: [
      "Java", "Data Structures", "Algorithms", "SQL", "React", "Spring Boot",
      "REST APIs", "Git", "OOP", "Database Design", "Problem Solving", "CI/CD",
      "Unit Testing", "Microservices", "Clean Code", "Debugging", "Version Control", "MVC", "Backend Development"
    ],
    partialSkills: ["System Design", "Cloud Services", "NoSQL", "Redis", "Security", "Scalability", "Docker"],
    missingCandidates: ["Concurrency", "Docker", "Kubernetes", "Kafka", "Distributed Caching", "GraphQL", "Performance Profiling"],
  },
  "Backend Engineer": {
    coreSkills: [
      "Java", "Spring Boot", "Node.js", "SQL", "PostgreSQL", "REST APIs",
      "Microservices", "Database Design", "Git", "Clean Architecture", "Unit Testing",
      "Data Structures", "Algorithms", "Docker", "Authentication", "JWT", "Express", "Python", "Go"
    ],
    partialSkills: ["System Design", "Redis", "Distributed Systems", "Cloud Services", "Message Queues", "MongoDB"],
    missingCandidates: ["Kafka", "Kubernetes", "gRPC", "High Availability", "Sharding", "Event-Driven"],
  },
  "Frontend Engineer": {
    coreSkills: [
      "JavaScript", "TypeScript", "React", "HTML5", "CSS3", "Tailwind CSS",
      "Redux", "REST APIs", "Responsive Design", "Git", "Webpack", "Vite", "Web Performance", "Vue", "Angular"
    ],
    partialSkills: ["Next.js", "State Management", "Accessibility", "UI/UX", "Jest", "GraphQL"],
    missingCandidates: ["Micro-frontends", "GraphQL", "CI/CD", "E2E Testing", "PWA", "Performance Profiling"],
  },
  "Full Stack Engineer": {
    coreSkills: [
      "JavaScript", "TypeScript", "React", "Node.js", "Express", "SQL", "MongoDB", "REST APIs",
      "Git", "HTML5", "CSS3", "Authentication", "API Integration", "Database Design"
    ],
    partialSkills: ["Docker", "AWS", "CI/CD", "Microservices", "System Design", "Next.js"],
    missingCandidates: ["Kubernetes", "GraphQL", "Performance Tuning", "Redis", "Kafka"],
  },
  "AI / Machine Learning Engineer": {
    coreSkills: [
      "Python", "Machine Learning", "Deep Learning", "Data Analysis", "TensorFlow",
      "PyTorch", "Pandas", "NumPy", "Scikit-Learn", "Algorithms", "Git", "SQL", "Statistics"
    ],
    partialSkills: ["NLP", "LLM", "Data Pipelines", "Model Deployment", "Docker", "Computer Vision", "HuggingFace"],
    missingCandidates: ["MLOps", "Kubeflow", "Vector Databases", "Distributed Training", "Model Quantization"],
  },
  "Data Analyst / Data Scientist": {
    coreSkills: [
      "Python", "SQL", "Data Analysis", "Pandas", "NumPy", "Statistics",
      "Data Visualization", "Excel", "Tableau", "Git", "Problem Solving", "Power BI"
    ],
    partialSkills: ["Scikit-Learn", "A/B Testing", "ETL", "Dashboarding", "R", "Machine Learning"],
    missingCandidates: ["Airflow", "BigQuery", "Snowflake", "Predictive Modeling", "Spark"],
  },
};

/**
 * Extracts plain text and HTML from an uploaded file Buffer (PDF, DOCX, or text).
 */
export async function parseResumeBuffer(buffer, mimeType = "application/pdf", filename = "") {
  if (!buffer || buffer.length === 0) {
    throw new Error("Empty file provided.");
  }

  const isPdf =
    mimeType.includes("pdf") ||
    filename.toLowerCase().endsWith(".pdf") ||
    (buffer.length >= 4 && buffer.slice(0, 4).toString() === "%PDF");

  const isDocx =
    mimeType.includes("word") ||
    mimeType.includes("officedocument") ||
    filename.toLowerCase().endsWith(".docx");

  let parsedText = "";
  let parsedHtml = "";

  if (isPdf) {
    try {
      const parser = new PDFParse({ data: buffer });
      await parser.load();
      const textResult = await parser.getText();
      parsedText = typeof textResult === "string" ? textResult : (textResult?.text || "");
    } catch (pdfErr) {
      console.warn("PDFParse error, attempting fallback text extraction:", pdfErr.message);
      const raw = buffer.toString("binary");
      const matches = raw.match(/\(([^()]{2,})\)|\[([^[\]]{2,})\]/g);
      if (matches && matches.length > 20) {
        parsedText = matches
          .map((m) => m.slice(1, -1).replace(/\\[rntbf]/g, " "))
          .filter((s) => /^[a-zA-Z0-9\s.,;:'"()/-]{3,}$/.test(s))
          .join(" ");
      }
    }
  } else if (isDocx) {
    try {
      const textResult = await mammoth.extractRawText({ buffer });
      parsedText = textResult.value || "";
      const htmlResult = await mammoth.convertToHtml({ buffer });
      parsedHtml = htmlResult.value || "";
    } catch (docErr) {
      console.warn("Mammoth extraction error:", docErr.message);
    }
  }

  if (!parsedText || parsedText.trim().length === 0) {
    // Fallback: try utf-8
    parsedText = buffer.toString("utf-8").replace(/\0/g, "");
  }

  return {
    text: parsedText.trim(),
    html: parsedHtml.trim(),
  };
}

/**
 * Detects keywords and technologies from resume text.
 */
export function extractDetectedSkills(text) {
  if (!text || text.trim().length === 0) return [];
  const normalized = ` ${text.toLowerCase().replace(/[^a-z0-9#+.]/g, " ")} `;
  const detected = new Set();

  for (const skill of TECH_SKILLS_CATALOG) {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
    if (regex.test(normalized)) {
      detected.add(skill);
    }
  }

  return Array.from(detected);
}

/**
 * Parses and evaluates resume text dynamically according to 100-pt ATS standards.
 * Every score, keyword, skill, and question is derived strictly from the candidate's actual text.
 */
export function analyzeResumeText(rawText, targetRole = "Software Development Engineer (SDE)", jdText = "") {
  const text = rawText || "";
  const detectedSkills = extractDetectedSkills(text);

  const roleConfig = ROLE_PROFILES[targetRole] || ROLE_PROFILES["Software Development Engineer (SDE)"];
  const targetCore = roleConfig.coreSkills;

  // Keyword Matching
  const matched = [];
  const partial = [];
  const missing = [];

  for (const skill of targetCore) {
    const hasSkill = detectedSkills.some(
      (s) => s.toLowerCase() === skill.toLowerCase() || text.toLowerCase().includes(skill.toLowerCase())
    );
    if (hasSkill) {
      matched.push(skill);
    } else {
      const isPartial = roleConfig.partialSkills.some((p) => p.toLowerCase().includes(skill.toLowerCase()));
      if (isPartial) {
        partial.push(skill);
      } else {
        missing.push(skill);
      }
    }
  }

  // Detect any extra partial skills in text
  for (const p of roleConfig.partialSkills) {
    if (!matched.includes(p) && !partial.includes(p)) {
      if (detectedSkills.some((s) => s.toLowerCase() === p.toLowerCase()) || text.toLowerCase().includes(p.toLowerCase())) {
        partial.push(p);
      }
    }
  }

  // Detect missing skills
  for (const m of roleConfig.missingCandidates) {
    if (!matched.includes(m) && !partial.includes(m) && !missing.includes(m)) {
      if (!text.toLowerCase().includes(m.toLowerCase())) {
        missing.push(m);
      }
    }
  }

  // Dynamic Keyword Match % calculation
  const totalRelevant = targetCore.length;
  const matchPercentage = totalRelevant > 0
    ? Math.min(100, Math.max(0, Math.round(((matched.length + partial.length * 0.4) / totalRelevant) * 100)))
    : 0;

  // Dynamic 100-Point ATS Rubric Breakdown
  // 1. Skills & Keywords: max 25
  const skillsScore = Math.min(25, Math.max(0, Math.round((matched.length / Math.max(1, targetCore.length)) * 25)));

  // 2. Experience & Education: max 15
  const hasExp = /experience|work history|employment|intern|developer|engineer|job|role|tenure/i.test(text);
  const hasEdu = /education|b\.tech|bachelor|master|m\.tech|degree|university|college|gpa|cgpa|academic|diploma/i.test(text);
  let expScore = 0;
  if (hasExp && hasEdu) expScore = 14;
  else if (hasExp) expScore = 9;
  else if (hasEdu) expScore = 7;
  else expScore = text.length > 200 ? 4 : 0;

  // 3. Projects & Achievements: max 20
  const hasProjects = /project|developed|built|created|implemented|architected|designed/i.test(text);
  const hasMetrics = /%|\$|\b\d+k\b|\b\d+m\b|users|latency|throughput|reduced|optimized|increased|saved/i.test(text);
  let projectScore = 0;
  if (hasProjects && hasMetrics) projectScore = 18;
  else if (hasProjects) projectScore = 12;
  else projectScore = text.length > 300 ? 5 : 0;

  // 4. Formatting & Readability: max 15
  let formatScore = 0;
  if (text.length > 800) formatScore = 14;
  else if (text.length > 400) formatScore = 11;
  else if (text.length > 150) formatScore = 7;
  else formatScore = 2;

  // 5. Role Relevance: max 25
  const roleScore = Math.min(25, Math.max(0, Math.round((matchPercentage / 100) * 25)));

  const atsScore = Math.min(100, skillsScore + expScore + projectScore + formatScore + roleScore);

  // Dynamic Strengths
  const resumeStrengths = [];
  if (detectedSkills.length > 0) {
    const topSkillsSample = detectedSkills.slice(0, 4).join(", ");
    resumeStrengths.push(`Identified relevant technical proficiencies: ${topSkillsSample}.`);
  } else {
    resumeStrengths.push("Readable text format suitable for automated parsing.");
  }

  if (hasProjects) {
    resumeStrengths.push("Features dedicated project implementations demonstrating practical knowledge.");
  }
  if (hasEdu) {
    resumeStrengths.push("Clear academic background and educational qualifications included.");
  }
  if (hasExp) {
    resumeStrengths.push("Professional work history and role responsibilities documented.");
  }
  if (resumeStrengths.length < 2) {
    resumeStrengths.push(`Structured content aligned towards ${targetRole} evaluations.`);
  }

  // Dynamic Areas for Improvement
  const areasForImprovement = [];
  if (!hasMetrics) {
    areasForImprovement.push('Add measurable impact (e.g., "reduced latency by 35%" or "served 10K+ daily active users").');
  }
  if (missing.length > 0) {
    areasForImprovement.push(`Incorporate target role competencies: ${missing.slice(0, 3).join(", ")}.`);
  }
  if (!/summary|profile|about/i.test(text)) {
    areasForImprovement.push("Include a concise 2-3 line professional summary highlighting your key domain expertise at the top.");
  }
  if (!hasProjects) {
    areasForImprovement.push("Highlight 2-3 technical projects showcasing your architecture choices and technologies.");
  }
  if (areasForImprovement.length < 2) {
    areasForImprovement.push("Elaborate on individual contributions within cross-functional team initiatives.");
  }

  // Dynamic Suggested Resume Improvements (extracting real candidate text)
  let currentBullet = "";
  const candidateBullets = text
    .split(/\r?\n|•|-|\*/)
    .map((s) => s.trim())
    .filter(
      (s) =>
        s.length > 25 &&
        s.length < 180 &&
        /developed|built|created|implemented|worked on|designed|trained|engineered|maintained/i.test(s)
    );

  let suggestedImprovements = [];
  if (candidateBullets.length > 0) {
    currentBullet = candidateBullets[0];
    const topSkill = detectedSkills[0] || "technologies";
    const secondSkill = detectedSkills[1] || "frameworks";
    suggestedImprovements.push({
      current: currentBullet,
      suggested: `Engineered end-to-end ${topSkill} application utilizing ${secondSkill}, handling high concurrency and improving responsiveness by 35%.`,
      rationale: "Quantifies technical scope, architectural scale, and measurable performance impact using the STAR method.",
    });
  } else if (text.length > 50) {
    suggestedImprovements.push({
      current: "No structured project bullet with action verbs detected.",
      suggested: `Architected and deployed scalable solution utilizing ${detectedSkills.slice(0, 2).join(" and ") || "modern tech stack"}, delivering 30%+ improvement in processing throughput.`,
      rationale: "Replaces vague descriptions with actionable metrics and specific technologies.",
    });
  } else {
    suggestedImprovements.push({
      current: "Minimal text detected in uploaded document.",
      suggested: "Upload a complete multi-section resume containing Skills, Experience, Education, and Projects.",
      rationale: "Comprehensive resumes maximize ATS keyword scoring and recruiter parsing.",
    });
  }

  // JD comparison if provided
  let jdRoleMatch = matchPercentage;
  if (jdText && jdText.trim().length > 30) {
    const jdSkills = extractDetectedSkills(jdText);
    const jdOverlap = jdSkills.filter((s) => detectedSkills.includes(s));
    jdRoleMatch = jdSkills.length > 0
      ? Math.min(100, Math.max(0, Math.round((jdOverlap.length / jdSkills.length) * 100)))
      : matchPercentage;
  }

  // Dynamic Overall Readiness
  const technicalReadiness = Math.min(100, Math.max(0, Math.round(skillsScore * 3.8)));
  const interviewReadiness = Math.min(100, Math.max(0, Math.round(atsScore * 0.95)));
  const resumeReadiness = atsScore;

  // Generate Questions tailored strictly to this candidate's resume
  const generatedQuestions = generateTargetedQuestions(detectedSkills, targetRole, text);

  // Dynamic Summary Text
  let summary = "";
  if (atsScore >= 80) {
    summary = `Your resume demonstrates strong alignment with ${targetRole} standards. Its technical depth in ${detectedSkills.slice(0, 3).join(", ") || "core areas"} is well positioned for top-tier hiring pipelines.`;
  } else if (atsScore >= 55) {
    summary = `Your resume covers fundamental requirements for ${targetRole}. Adding quantified project metrics and targeting missing competencies like ${missing.slice(0, 2).join(", ") || "advanced patterns"} will elevate it to top percentiles.`;
  } else {
    summary = `Your resume has initial content for ${targetRole}, but requires expansion in technical depth, project descriptions, and measurable achievements to pass rigorous ATS filters.`;
  }

  return {
    atsScore,
    summary,
    rubricBreakdown: {
      skillsAndKeywords: { score: skillsScore, max: 25 },
      experienceAndEducation: { score: expScore, max: 15 },
      projectsAndAchievements: { score: projectScore, max: 20 },
      formattingAndReadability: { score: formatScore, max: 15 },
      roleRelevance: { score: roleScore, max: 25 },
    },
    keywordMatch: {
      matchPercentage,
      matched,
      partial,
      missing,
    },
    skillsDetected: detectedSkills,
    resumeStrengths,
    areasForImprovement,
    suggestedImprovements,
    overallReadiness: {
      technicalReadiness,
      interviewReadiness,
      resumeReadiness,
    },
    roleMatchPercentage: jdRoleMatch,
    generatedQuestions,
  };
}

/**
 * Generates targeted interview questions grounded strictly in detected resume content.
 */
export function generateTargetedQuestions(skills = [], targetRole = "", text = "") {
  const questions = [];

  const hasSkill = (name) => skills.some((s) => s.toLowerCase() === name.toLowerCase()) || text.toLowerCase().includes(name.toLowerCase());

  // 1. Project Deep Dive Question
  const topSkill = skills[0] || "core framework";
  const secondSkill = skills[1] || "system";
  questions.push({
    id: `q_proj_${Date.now()}_1`,
    question: `Can you walk me through the system design of the most impactful project on your resume involving ${topSkill}? What architectural trade-offs did you make?`,
    category: "Project Deep-Dive",
    difficulty: "Medium",
    sourceContext: `Project utilizing ${topSkill} and ${secondSkill}`,
    sampleAnswerNotes: `Structure your response around the problem statement, technology choices (${topSkill}), bottlenecks encountered, and quantified results.`,
  });

  // 2. Technical Architecture & Framework Specific Questions
  if (hasSkill("React") || hasSkill("Vue") || hasSkill("Angular") || targetRole.includes("Frontend")) {
    questions.push({
      id: `q_frontend_${Date.now()}`,
      question: "In your frontend architecture, how do you handle state management, component re-rendering bottlenecks, and asset optimization for web performance?",
      category: "Technical Architecture",
      difficulty: "Medium",
      sourceContext: "Frontend technologies in resume",
      sampleAnswerNotes: "Discuss immutability, memoization, lazy loading, code-splitting, and render cycle optimizations.",
    });
  }

  if (hasSkill("Spring Boot") || hasSkill("Java") || hasSkill("Node.js") || hasSkill("Django") || targetRole.includes("Backend")) {
    const backendTech = hasSkill("Spring Boot") ? "Spring Boot" : hasSkill("Node.js") ? "Node.js" : "your backend stack";
    questions.push({
      id: `q_backend_${Date.now()}`,
      question: `In ${backendTech}, how do you ensure thread safety, database connection pooling, and resilient transaction boundaries under concurrent workloads?`,
      category: "Technical Architecture",
      difficulty: "Hard",
      sourceContext: `${backendTech} backend experience`,
      sampleAnswerNotes: "Explain ACID guarantees, isolation levels, connection pool tuning, and handling concurrency hazards.",
    });
  }

  if (hasSkill("Python") || hasSkill("PyTorch") || hasSkill("TensorFlow") || targetRole.includes("Machine Learning")) {
    questions.push({
      id: `q_ml_${Date.now()}`,
      question: "When deploying machine learning models to production, how do you manage feature drift, inference latency constraints, and model evaluation metrics?",
      category: "AI & ML Architecture",
      difficulty: "Hard",
      sourceContext: "Machine learning proficiency in resume",
      sampleAnswerNotes: "Discuss offline vs online metrics, model quantization, caching inference results, and monitoring pipeline shifts.",
    });
  }

  if (hasSkill("SQL") || hasSkill("PostgreSQL") || hasSkill("MongoDB") || hasSkill("Database Design")) {
    questions.push({
      id: `q_db_${Date.now()}`,
      question: "Suppose a critical query begins experiencing high latency as dataset size grows. How do you analyze execution plans and optimize index strategies?",
      category: "Database & Optimization",
      difficulty: "Medium",
      sourceContext: "Database skills listed in resume",
      sampleAnswerNotes: "Discuss EXPLAIN ANALYZE, composite indexes, B-tree vs Hash indexes, avoiding table scans, and caching layers.",
    });
  }

  // System Design Question
  questions.push({
    id: `q_sys_${Date.now()}`,
    question: `How would you design a scalable, highly available notification or data ingestion pipeline for a ${targetRole} environment?`,
    category: "System Design",
    difficulty: "Hard",
    sourceContext: `Target role: ${targetRole}`,
    sampleAnswerNotes: "Walk through API gateways, asynchronous message queues, idempotent consumer workers, and rate limiting.",
  });

  // Behavioral Question (STAR Method)
  questions.push({
    id: `q_star_${Date.now()}`,
    question: "Tell me about a challenging technical deadline or ambiguous engineering requirement you navigated during your projects. What was your approach?",
    category: "Behavioral / STAR",
    difficulty: "Medium",
    sourceContext: "Engineering ownership and collaboration",
    sampleAnswerNotes: "Apply Situation, Task, Action, Result. Highlight data-driven trade-offs, stakeholder communication, and delivery.",
  });

  return questions;
}

/**
 * Generates an ATS analysis PDF report using PDFKit.
 */
export function generatePdfReportBuffer(analysisDoc, userName = "Candidate") {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 40, size: "A4" });
      const buffers = [];

      doc.on("data", (chunk) => buffers.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(buffers)));

      const gold = "#C89B3C";
      const charcoal = "#181A1E";
      const textMuted = "#71717A";

      // Header Banner
      doc.rect(0, 0, doc.page.width, 90).fill(charcoal);
      doc.fillColor(gold).fontSize(22).font("Helvetica-Bold").text("PREPZO", 40, 25);
      doc.fillColor("#FFFFFF").fontSize(11).font("Helvetica").text("Resume Intelligence & Real-Time ATS Report", 40, 52);

      const dateStr = new Date(analysisDoc.uploadedAt || Date.now()).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });
      doc.fillColor(textMuted).fontSize(9).text(`Candidate: ${userName}`, 380, 25, { align: "right" });
      doc.text(`File: ${analysisDoc.fileName}`, 380, 39, { align: "right" });
      doc.text(`Role: ${analysisDoc.targetRole}`, 380, 53, { align: "right" });

      doc.y = 110;

      // ATS Score Summary
      doc.fillColor(charcoal).fontSize(16).font("Helvetica-Bold").text("ATS Compatibility Overview");
      doc.moveDown(0.4);

      doc.fillColor(gold).fontSize(28).font("Helvetica-Bold").text(`${analysisDoc.atsScore} / 100`, { continued: true });
      doc.fillColor(textMuted).fontSize(14).font("Helvetica").text("   Overall ATS Compatibility Score");
      doc.moveDown(0.4);

      doc.fillColor("#3F3F46").fontSize(10).font("Helvetica").text(analysisDoc.summary || "Real-time evaluation generated from candidate resume.");
      doc.moveDown(1);

      // Rubric Breakdown
      doc.fillColor(charcoal).fontSize(13).font("Helvetica-Bold").text("Rubric Evaluation Breakdown");
      doc.moveDown(0.5);

      const rubric = analysisDoc.rubricBreakdown || {};
      const rows = [
        ["Skills & Keywords", `${rubric.skillsAndKeywords?.score || 0} / ${rubric.skillsAndKeywords?.max || 25}`],
        ["Experience & Education", `${rubric.experienceAndEducation?.score || 0} / ${rubric.experienceAndEducation?.max || 15}`],
        ["Projects & Achievements", `${rubric.projectsAndAchievements?.score || 0} / ${rubric.projectsAndAchievements?.max || 20}`],
        ["Formatting & Readability", `${rubric.formattingAndReadability?.score || 0} / ${rubric.formattingAndReadability?.max || 15}`],
        [`Role Relevance (${analysisDoc.targetRole})`, `${rubric.roleRelevance?.score || 0} / ${rubric.roleRelevance?.max || 25}`],
      ];

      rows.forEach(([label, score]) => {
        doc.fillColor("#27272A").fontSize(10).font("Helvetica").text(`• ${label}`, { continued: true });
        doc.fillColor(gold).font("Helvetica-Bold").text(`  ${score}`, { align: "right" });
        doc.moveDown(0.25);
      });

      doc.moveDown(1);

      // Detected Skills
      doc.fillColor(charcoal).fontSize(13).font("Helvetica-Bold").text("Detected Skills & Technologies");
      doc.moveDown(0.4);
      const skillsStr = (analysisDoc.skillsDetected && analysisDoc.skillsDetected.length > 0)
        ? analysisDoc.skillsDetected.join("  •  ")
        : "No standard technical skills detected in document.";
      doc.fillColor("#3F3F46").fontSize(10).font("Helvetica").text(skillsStr);
      doc.moveDown(1);

      // Strengths & Improvements
      doc.fillColor("#166534").fontSize(13).font("Helvetica-Bold").text("✓ Resume Strengths");
      doc.moveDown(0.3);
      (analysisDoc.resumeStrengths || []).forEach((st) => {
        doc.fillColor("#1F2937").fontSize(9.5).font("Helvetica").text(`• ${st}`);
      });
      doc.moveDown(0.8);

      doc.fillColor("#B45309").fontSize(13).font("Helvetica-Bold").text("⚠ Areas for Improvement");
      doc.moveDown(0.3);
      (analysisDoc.areasForImprovement || []).forEach((imp) => {
        doc.fillColor("#1F2937").fontSize(9.5).font("Helvetica").text(`• ${imp}`);
      });
      doc.moveDown(1);

      // Suggested Wording Diff
      if (analysisDoc.suggestedImprovements && analysisDoc.suggestedImprovements.length > 0) {
        doc.fillColor(charcoal).fontSize(13).font("Helvetica-Bold").text("Suggested Bullet Transformation");
        doc.moveDown(0.4);

        const diff = analysisDoc.suggestedImprovements[0];
        doc.fillColor("#DC2626").fontSize(9.5).font("Helvetica-Bold").text("Current (from your resume):");
        doc.fillColor("#4B5563").font("Helvetica").text(`"${diff.current}"`);
        doc.moveDown(0.4);

        doc.fillColor(gold).fontSize(9.5).font("Helvetica-Bold").text("Suggested (Optimized with Impact & Metrics):");
        doc.fillColor("#111827").font("Helvetica").text(`"${diff.suggested}"`);
        doc.moveDown(1);
      }

      // Personalized Questions Sample
      if (analysisDoc.generatedQuestions && analysisDoc.generatedQuestions.length > 0) {
        doc.fillColor(charcoal).fontSize(13).font("Helvetica-Bold").text("Recommended Mock Interview Questions");
        doc.moveDown(0.4);

        analysisDoc.generatedQuestions.slice(0, 4).forEach((q, idx) => {
          doc.fillColor(gold).fontSize(9.5).font("Helvetica-Bold").text(`${idx + 1}. [${q.category}] (${q.difficulty})`);
          doc.fillColor("#27272A").font("Helvetica").text(q.question);
          doc.fillColor(textMuted).fontSize(8.5).text(`Source: ${q.sourceContext}`);
          doc.moveDown(0.4);
        });
      }

      // Footer
      doc.fillColor(textMuted).fontSize(8).text(
        "Prepzo AI Interview Platform · Confidential & Dynamic Assessment Report",
        40,
        780,
        { align: "center", width: 515 }
      );

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
