import express from "express";

import {
  getCurrentUser,
  updateCurrentUser,
} from "../controllers/user.controller.js";

import authMiddleware from "../middleware/auth.middleware.js";

const router = express.Router();

router.get(
  "/me",
  authMiddleware,
  getCurrentUser
);

router.put(
  "/me",
  authMiddleware,
  updateCurrentUser
);

export default router;