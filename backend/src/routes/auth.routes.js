
import { Router } from "express";
import {
  login,
  getCurrentUser,
  logout,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

// Public route: employees use this endpoint to log in.
router.post("/login", login);

// Protected route: requires a valid access token.
router.get("/me", authenticate, getCurrentUser);

// Protected logout route: records audit event for session termination.
router.post("/logout", authenticate, logout);

export default router;
