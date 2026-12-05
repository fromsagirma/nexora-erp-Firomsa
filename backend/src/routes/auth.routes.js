
import { Router } from "express";
import {
  login,
  refreshToken,
  getCurrentUser,
  logout,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";

const router = Router();

// Public routes: employees use these endpoints to log in and refresh tokens.
router.post("/login", login);
router.post("/refresh", refreshToken);

// Protected route: requires a valid access token.
router.get("/me", authenticate, getCurrentUser);

// Protected logout route: revokes active token and records audit event.
router.post("/logout", authenticate, logout);

export default router;
