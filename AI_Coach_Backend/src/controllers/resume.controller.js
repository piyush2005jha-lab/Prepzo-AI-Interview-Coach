import fs from "node:fs";
import path from "node:path";
import ResumeAnalysis from "../models/ResumeAnalysis.js";
import User from "../models/User.js";
import Interview from "../models/Interview.js";
import {
  parseResumeBuffer,
  analyzeResumeText,
  generatePdfReportBuffer,
} from "../services/resumeAnalysis.service.js";

// Ensure uploads/resumes directory exists regardless of whether cwd is repo root or AI_Coach_Backend
const RESUMES_UPLOAD_DIR = path.resolve(
  process.cwd().endsWith("AI_Coach_Backend")
    ? "uploads/resumes"
    : "AI_Coach_Backend/uploads/resumes"
);
if (!fs.existsSync(RESUMES_UPLOAD_DIR)) {
  fs.mkdirSync(RESUMES_UPLOAD_DIR, { recursive: true });
}

// POST /api/resume/upload
export const uploadResume = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: "No resume file provided." });
    }

    const { originalname, mimetype, size, buffer } = req.file;
    const targetRole = req.body?.targetRole || "Software Development Engineer (SDE)";

    const sizeMb = (size / (1024 * 1024)).toFixed(1);
    const fileSizeStr = `${sizeMb} MB`;

    // Generate unique resume ID
    const resumeId = `res_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const safeBaseName = originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const diskFileName = `${userId}_${resumeId}_${safeBaseName}`;
    const storagePath = path.join(RESUMES_UPLOAD_DIR, diskFileName);

    // Save uploaded file to disk
    fs.writeFileSync(storagePath, buffer);

    // Parse plain text and formatted HTML (for DOCX preview)
    const { text: parsedText, html: parsedHtml } = await parseResumeBuffer(buffer, mimetype, originalname);

    if (!parsedText || parsedText.trim().length === 0) {
      // Clean up file on failure
      try { fs.unlinkSync(storagePath); } catch {}
      return res.status(400).json({
        success: false,
        message: "Could not extract readable text from the uploaded resume. Please upload a standard text-based PDF or DOCX file.",
      });
    }

    // Deep Dynamic ATS Analysis based strictly on candidate's extracted content
    const analysis = analyzeResumeText(parsedText, targetRole);

    // Find existing resume record to replace old file safely
    const existing = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });
    if (existing && existing.fileStoragePath && fs.existsSync(existing.fileStoragePath)) {
      try {
        fs.unlinkSync(existing.fileStoragePath);
      } catch (err) {
        console.warn("Could not delete previous resume file:", err.message);
      }
    }

    let doc = existing;
    if (!doc) {
      doc = new ResumeAnalysis({ userId, resumeId });
    } else {
      doc.resumeId = resumeId;
    }

    doc.fileName = originalname;
    doc.fileStoragePath = storagePath;
    doc.fileSize = fileSizeStr;
    doc.fileType = mimetype;
    doc.uploadedAt = new Date();
    doc.parsedText = parsedText;
    doc.parsedHtml = parsedHtml;
    doc.targetRole = targetRole;
    doc.atsScore = analysis.atsScore;
    doc.summary = analysis.summary;
    doc.rubricBreakdown = analysis.rubricBreakdown;
    doc.keywordMatch = analysis.keywordMatch;
    doc.skillsDetected = analysis.skillsDetected;
    doc.resumeStrengths = analysis.resumeStrengths;
    doc.areasForImprovement = analysis.areasForImprovement;
    doc.suggestedImprovements = analysis.suggestedImprovements;
    doc.overallReadiness = analysis.overallReadiness;
    doc.generatedQuestions = analysis.generatedQuestions;
    doc.status = "completed";

    await doc.save();

    return res.status(200).json({
      success: true,
      message: "Resume uploaded, parsed, and analyzed successfully.",
      data: doc,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/resume/latest
export const getLatestResumeAnalysis = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    const record = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });

    if (!record) {
      // Dynamic Empty State: Return exists: false without fabricating fake records
      return res.status(200).json({
        success: true,
        exists: false,
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      exists: true,
      data: record,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/resume/file (Serve actual uploaded original PDF or DOCX file)
export const getResumeFile = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    const record = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });
    if (!record || !record.fileStoragePath || !fs.existsSync(record.fileStoragePath)) {
      return res.status(404).json({ success: false, message: "No active resume document found on server." });
    }

    const isDownload = req.query.download === "true";
    const disposition = isDownload ? "attachment" : "inline";
    const safeName = record.fileName.replace(/[^a-zA-Z0-9._-]/g, "_");

    res.setHeader("Content-Type", record.fileType || "application/pdf");
    res.setHeader("Content-Disposition", `${disposition}; filename="${safeName}"`);

    const fileStream = fs.createReadStream(record.fileStoragePath);
    fileStream.pipe(res);
  } catch (error) {
    next(error);
  }
};

// GET /api/resume/preview (Metadata and preview text/html for viewer)
export const getResumePreview = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const record = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });

    if (!record) {
      return res.status(404).json({ success: false, message: "No resume found to preview." });
    }

    return res.status(200).json({
      success: true,
      data: {
        fileName: record.fileName,
        fileType: record.fileType,
        fileSize: record.fileSize,
        parsedText: record.parsedText,
        parsedHtml: record.parsedHtml,
        uploadedAt: record.uploadedAt,
        downloadUrl: `/api/resume/file?download=true`,
        viewUrl: `/api/resume/file`,
      },
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/resume/target-role
export const updateTargetRole = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const { targetRole } = req.body;

    if (!targetRole || typeof targetRole !== "string") {
      return res.status(400).json({ success: false, message: "Valid targetRole is required." });
    }

    const record = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });
    if (!record) {
      return res.status(404).json({ success: false, message: "No active resume found to update." });
    }

    record.targetRole = targetRole.trim();

    // Re-run dynamic analysis with the new target role
    const updated = analyzeResumeText(
      record.parsedText,
      record.targetRole,
      record.jobDescription?.text || ""
    );

    record.atsScore = updated.atsScore;
    record.summary = updated.summary;
    record.rubricBreakdown = updated.rubricBreakdown;
    record.keywordMatch = updated.keywordMatch;
    record.skillsDetected = updated.skillsDetected;
    record.resumeStrengths = updated.resumeStrengths;
    record.areasForImprovement = updated.areasForImprovement;
    record.overallReadiness = updated.overallReadiness;
    record.generatedQuestions = updated.generatedQuestions;
    if (record.jobDescription?.fileName) {
      record.jobDescription.roleMatchPercentage = updated.roleMatchPercentage;
    }

    await record.save();

    return res.status(200).json({
      success: true,
      message: `Target role updated to ${targetRole}.`,
      data: record,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/resume/jd
export const uploadOrSetJobDescription = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const record = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });
    if (!record) {
      return res.status(404).json({ success: false, message: "Please upload a resume first." });
    }

    let jdText = "";
    let jdFileName = "Target_Job_Description.pdf";

    if (req.file) {
      jdFileName = req.file.originalname;
      const { text } = await parseResumeBuffer(req.file.buffer, req.file.mimetype, req.file.originalname);
      jdText = text;
    } else if (req.body?.jdText) {
      jdText = String(req.body.jdText).trim();
      if (req.body.fileName) jdFileName = req.body.fileName.trim();
    } else {
      return res.status(400).json({ success: false, message: "Please provide a JD file or text." });
    }

    const updated = analyzeResumeText(record.parsedText, record.targetRole, jdText);

    record.jobDescription = {
      fileName: jdFileName,
      text: jdText,
      roleMatchPercentage: updated.roleMatchPercentage,
      uploadedAt: new Date(),
    };

    record.keywordMatch = updated.keywordMatch;
    record.areasForImprovement = updated.areasForImprovement;
    await record.save();

    return res.status(200).json({
      success: true,
      message: "Job description analyzed successfully.",
      data: record,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/resume/jd
export const removeJobDescription = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const record = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });

    if (record) {
      record.jobDescription = {
        fileName: "",
        text: "",
        roleMatchPercentage: 0,
        uploadedAt: null,
      };

      const updated = analyzeResumeText(record.parsedText, record.targetRole, "");
      record.keywordMatch = updated.keywordMatch;
      record.areasForImprovement = updated.areasForImprovement;
      await record.save();
    }

    return res.status(200).json({
      success: true,
      message: "Job description removed.",
      data: record,
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/resume/regenerate
export const regenerateAnalysis = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const record = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });

    if (!record) {
      return res.status(404).json({ success: false, message: "No active resume found to regenerate." });
    }

    const updated = analyzeResumeText(
      record.parsedText,
      record.targetRole,
      record.jobDescription?.text || ""
    );

    record.atsScore = updated.atsScore;
    record.summary = updated.summary;
    record.rubricBreakdown = updated.rubricBreakdown;
    record.keywordMatch = updated.keywordMatch;
    record.skillsDetected = updated.skillsDetected;
    record.resumeStrengths = updated.resumeStrengths;
    record.areasForImprovement = updated.areasForImprovement;
    record.suggestedImprovements = updated.suggestedImprovements;
    record.overallReadiness = updated.overallReadiness;
    record.generatedQuestions = updated.generatedQuestions;
    if (record.jobDescription?.fileName) {
      record.jobDescription.roleMatchPercentage = updated.roleMatchPercentage;
    }

    await record.save();

    return res.status(200).json({
      success: true,
      message: "Analysis regenerated successfully.",
      data: record,
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/resume/report/download
export const downloadReport = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const record = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });

    if (!record) {
      return res.status(404).json({ success: false, message: "No active resume found to generate report." });
    }

    const user = await User.findById(userId);
    const pdfBuffer = await generatePdfReportBuffer(record, user?.name || "Candidate");

    const safeFileName = (record.fileName || "Resume")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .replace(/_pdf$/i, "");

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Prepzo_ATS_Report_${safeFileName}.pdf"`
    );
    res.setHeader("Content-Length", pdfBuffer.length);

    return res.end(pdfBuffer);
  } catch (error) {
    next(error);
  }
};

// POST /api/resume/start-mock
export const startResumeBasedMock = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    const { persona = "Strict Tech Lead", targetRole } = req.body || {};

    const record = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });
    if (!record) {
      return res.status(400).json({ success: false, message: "Please upload a resume first to start a resume-based mock interview." });
    }

    const effectiveRole = targetRole || record.targetRole || "Software Development Engineer (SDE)";

    const questionsList = (record.generatedQuestions || []).map((q, idx) => ({
      questionKey: `RESUME_${idx + 1}_${Date.now()}`,
      questionText: q.question,
      questionType: "technical",
      category: q.category || "Project Deep-Dive",
      topic: q.sourceContext || "Resume Foundations",
      difficulty: q.difficulty || "Medium",
      expectedConcepts: [record.targetRole, ...(record.skillsDetected || []).slice(0, 3)],
      sampleAnswer: q.sampleAnswerNotes,
      sourceLabel: `RESUME INTELLIGENCE (${persona})`,
      hint: `Think about your specific contribution and architectural trade-offs in this project.`,
    }));

    const interviewSession = await Interview.create({
      userId,
      title: `Resume-Based Mock (${persona})`,
      track: "Software Engineering",
      role: effectiveRole,
      category: "Resume-Based Mock",
      topics: (record.skillsDetected || []).slice(0, 5),
      status: "in_progress",
      startedAt: new Date(),
      questions: questionsList,
    });

    return res.status(201).json({
      success: true,
      message: "Resume-based mock interview session created.",
      sessionId: interviewSession._id,
      session: interviewSession,
    });
  } catch (error) {
    next(error);
  }
};

// DELETE /api/resume
export const deleteResume = async (req, res, next) => {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    // Find and delete the active stored file from disk
    const existing = await ResumeAnalysis.findOne({ userId }).sort({ updatedAt: -1 });
    if (existing && existing.fileStoragePath && fs.existsSync(existing.fileStoragePath)) {
      try {
        fs.unlinkSync(existing.fileStoragePath);
      } catch (err) {
        console.warn("Could not delete stored file on disk:", err.message);
      }
    }

    // Delete record from database
    await ResumeAnalysis.deleteMany({ userId });

    return res.status(200).json({
      success: true,
      message: "Resume and associated ATS analysis removed successfully.",
    });
  } catch (error) {
    next(error);
  }
};
