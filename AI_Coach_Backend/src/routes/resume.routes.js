import express from "express";
import multer from "multer";
import authMiddleware from "../middleware/auth.middleware.js";
import {
  uploadResume,
  getLatestResumeAnalysis,
  getResumeFile,
  getResumePreview,
  updateTargetRole,
  uploadOrSetJobDescription,
  removeJobDescription,
  regenerateAnalysis,
  downloadReport,
  startResumeBasedMock,
  deleteResume,
} from "../controllers/resume.controller.js";

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter(req, file, cb) {
    const isPdf = file.mimetype === "application/pdf" || file.originalname.toLowerCase().endsWith(".pdf");
    const isDoc =
      file.mimetype === "application/msword" ||
      file.mimetype ===
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
      file.originalname.toLowerCase().endsWith(".docx") ||
      file.originalname.toLowerCase().endsWith(".doc");

    if (isPdf || isDoc || file.mimetype === "text/plain") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF, DOCX, or text files are supported."));
    }
  },
});

router.use(authMiddleware);

router.get("/latest", getLatestResumeAnalysis);
router.get("/file", getResumeFile);
router.get("/preview", getResumePreview);
router.post("/upload", upload.single("file"), uploadResume);
router.post("/target-role", updateTargetRole);
router.post("/jd", upload.single("file"), uploadOrSetJobDescription);
router.delete("/jd", removeJobDescription);
router.post("/regenerate", regenerateAnalysis);
router.get("/report/download", downloadReport);
router.post("/start-mock", startResumeBasedMock);
router.delete("/", deleteResume);

export default router;
