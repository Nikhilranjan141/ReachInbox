 
import { Router, type Request, type Response } from "express";
import { OAuth2Client } from "google-auth-library";
import { createHash, randomBytes } from "crypto";
import { prisma } from "../config/database";
import { redisConnection } from "../config/redis";
import {
  hashPassword,
  verifyPassword,
} from "../services/passwordAuth.service";

const router = Router();
const frontendUrl = process.env.FRONTEND_URL || "https://reachinbox-1bg2.onrender.com";
const sessionCookieName = "reachinbox_session";
const sessionMaxAgeSeconds = 7 * 24 * 60 * 60;
const allowedReturnPaths = new Set([
  "/",
  "/compose",
  "/emails",
  "/scheduled",
  "/queued",
  "/processing",
  "/failed",
  "/upload",
  "/integrations",
  "/settings",
]);

function getSessionToken(req: Request) {
  const cookies = req.headers.cookie?.split(";") || [];
  const sessionCookie = cookies.find((cookie) =>
    cookie.trim().startsWith(`${sessionCookieName}=`)
  );
  return sessionCookie?.trim().slice(sessionCookieName.length + 1) || null;
}


function setSessionCookie(res: Response, token: string) {
  const isProduction = process.env.NODE_ENV === "production";

  res.cookie(sessionCookieName, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    maxAge: sessionMaxAgeSeconds * 1000,
  });
}

function clearSessionCookie(res: Response) {
  const isProduction = process.env.NODE_ENV === "production";

  res.clearCookie(sessionCookieName, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
  });
}

function redirectToFrontend(
  res: Response,
  returnTo: string,
  result: "connected" | "error",
  reason?: string
) {
  const destination =
    result === "error" && returnTo === "/" ? "/login" : returnTo;
  const url = new URL(destination, frontendUrl);
  if (returnTo === "/integrations") {
    url.searchParams.set("google", result);
    if (reason) {
      url.searchParams.set("reason", reason);
    }
  } else if (result === "error" && reason) {
    url.searchParams.set("error", reason);
  }
  return res.redirect(url.toString());
}

const googleClient = new OAuth2Client(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_CALLBACK_URL
);

// Step 1: Google Login
router.get("/google", async (req, res) => {
  try {
    if (
      !process.env.GOOGLE_CLIENT_ID ||
      !process.env.GOOGLE_CLIENT_SECRET ||
      !process.env.GOOGLE_CALLBACK_URL
    ) {
      return res.status(503).json({
        success: false,
        message: "Google OAuth is not configured",
      });
    }

    const requestedReturnTo =
      typeof req.query.returnTo === "string" ? req.query.returnTo : "/";
    const returnTo = allowedReturnPaths.has(requestedReturnTo)
      ? requestedReturnTo
      : "/";
    const state = randomBytes(16).toString("hex");

    await redisConnection.set(
  `google-oauth-state:${state}`,
  JSON.stringify({ returnTo }),
  "EX",
  600
);

const savedState = await redisConnection.get(
  `google-oauth-state:${state}`
);

if (!savedState) {
  throw new Error("Google OAuth state could not be saved in Redis");
}

console.log("Google OAuth state saved successfully");

    const url = googleClient.generateAuthUrl({
      access_type: "offline",
      scope: ["email", "profile"],
      state,
      redirect_uri: process.env.GOOGLE_CALLBACK_URL,
    });

    return res.redirect(url);
  } catch (error) {
    console.error("Google auth error:", error);
    return res.status(500).json({ message: "Google login failed" });
  }
});

// Step 2: Google Callback
router.get("/google/callback", async (req, res) => {
  try {
    const { code, state, error } = req.query;

    if (typeof state !== "string") {
  return res.status(400).send("Invalid Google OAuth callback");
}

const stateValue = await redisConnection.get(
  `google-oauth-state:${state}`
);

console.log("OAuth state exists:", !!stateValue);

if (!stateValue) {
  return res.status(400).send("Invalid or expired Google OAuth state");
}

    await redisConnection.del(`google-oauth-state:${state}`);

    let returnTo = "/";
    try {
      const stateData = JSON.parse(stateValue) as { returnTo?: string };
      if (stateData.returnTo && allowedReturnPaths.has(stateData.returnTo)) {
        returnTo = stateData.returnTo;
      }
    } catch (stateError) {
      console.error("Invalid Google OAuth state data:", stateError);
      return res.status(400).send("Invalid Google OAuth state");
    }

    if (error) {
      return redirectToFrontend(
        res,
        returnTo,
        "error",
        "Google authorization was denied"
      );
    }

    if (typeof code !== "string") {
      return res.status(400).send("Invalid Google OAuth callback");
    }

    const { tokens } = await googleClient.getToken(code);

    if (!tokens.id_token) {
      return res.status(401).send("Google ID token missing");
    }

    const ticket = await googleClient.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email) {
      return res.status(401).send("Google profile invalid");
    }

    const user = await prisma.user.upsert({
      where: { googleId: payload.sub },
      update: {
        name: payload.name,
        email: payload.email,
        picture: payload.picture,
      },
      create: {
        googleId: payload.sub,
        name: payload.name,
        email: payload.email,
        picture: payload.picture,
      },
    });

    const sessionToken = randomBytes(32).toString("hex");

    await redisConnection.set(
      `session:${sessionToken}`,
      user.id,
      "EX",
      sessionMaxAgeSeconds
    );
    setSessionCookie(res, sessionToken);

    await Promise.all([
      redisConnection.set(
        "google:last_connected_user",
        user.id,
        "EX",
        sessionMaxAgeSeconds
      ),
      redisConnection.set(
        "google:integration",
        JSON.stringify({
          name: user.name,
          email: user.email,
          picture: user.picture,
        }),
        "EX",
        sessionMaxAgeSeconds
      ),
    ]);

    return redirectToFrontend(res, returnTo, "connected");
  } catch (error) {
    console.error("Google callback error:", error);
    return redirectToFrontend(
      res,
      "/",
      "error",
      "Google authentication failed"
    );
  }
});

router.get("/session", async (req, res) => {
  res.set("Cache-Control", "no-store");

  try {
    const token = getSessionToken(req);
    if (!token) {
      return res.status(401).json({ authenticated: false });
    }

    const userId = await redisConnection.get(`session:${token}`);
    if (!userId) {
      clearSessionCookie(res);
      return res.status(401).json({ authenticated: false });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, picture: true },
    });

    if (!user) {
      await redisConnection.del(`session:${token}`);
      clearSessionCookie(res);
      return res.status(401).json({ authenticated: false });
    }

    return res.json({ authenticated: true, user });
  } catch (error) {
    console.error("Session verification error:", error);
    return res.status(500).json({
      authenticated: false,
      message: "Unable to verify login session",
    });
  }
});

router.post("/login", async (req, res) => {
  res.set("Cache-Control", "no-store");

  const email =
    typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password =
    typeof req.body?.password === "string" ? req.body.password : "";

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 1 ||
    password.length > 128
  ) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid email address and password.",
    });
  }

  try {
    const attemptId = createHash("sha256")
      .update(`${req.ip || "unknown"}:${email}`)
      .digest("hex");
    const attemptsKey = `auth:login-attempts:${attemptId}`;
    const attempts = await redisConnection.incr(attemptsKey);
    if (attempts === 1) {
      await redisConnection.expire(attemptsKey, 15 * 60);
    }
    if (attempts > 10) {
      return res.status(429).json({
        success: false,
        message: "Too many login attempts. Try again in 15 minutes.",
      });
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        picture: true,
        passwordHash: true,
      },
    });
    const validPassword =
      user?.passwordHash
        ? await verifyPassword(password, user.passwordHash)
        : false;

    if (!user || !validPassword) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const sessionToken = randomBytes(32).toString("hex");
    await Promise.all([
      redisConnection.set(
        `session:${sessionToken}`,
        user.id,
        "EX",
        sessionMaxAgeSeconds
      ),
      redisConnection.del(attemptsKey),
    ]);
    setSessionCookie(res, sessionToken);

    return res.json({
      success: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        picture: user.picture,
      },
    });
  } catch (error) {
    console.error("Email login error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to log in. Please try again.",
    });
  }
});

router.put("/password", async (req, res) => {
  const token = getSessionToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Sign in with Google before setting an email password.",
    });
  }

  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (password.length < 8 || password.length > 128) {
    return res.status(400).json({
      success: false,
      message: "Password must be between 8 and 128 characters.",
    });
  }

  try {
    const userId = await redisConnection.get(`session:${token}`);
    if (!userId) {
      clearSessionCookie(res);
      return res.status(401).json({
        success: false,
        message: "Your session has expired. Sign in again.",
      });
    }

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await hashPassword(password) },
    });

    return res.json({
      success: true,
      message: "Email password set successfully. You can now sign in with email.",
    });
  } catch (error) {
    console.error("Set password error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to set password. Please try again.",
    });
  }
});

router.post("/logout", async (req, res) => {
  try {
    const token = getSessionToken(req);
    if (token) {
      await redisConnection.del(`session:${token}`);
    }
    clearSessionCookie(res);
    return res.json({ success: true });
  } catch (error) {
    console.error("Logout error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to log out",
    });
  }
});

export default router;
