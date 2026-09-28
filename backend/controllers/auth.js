import bcrypt from 'bcrypt';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import config from '../config.js';
import {
  createUser,
  findUserByEmail,
  saveRefreshToken,
  findRefreshToken,
  deleteRefreshToken,
} from '../models/user.js';

function generateAccessToken(userId) {
  return jwt.sign({ userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

function generateRefreshToken(userId) {
  return jwt.sign(
    { userId, jti: crypto.randomUUID() },
    config.refreshTokenSecret,
    { expiresIn: config.refreshTokenExpiresIn },
  );
}

function parseExpiry(expiresIn) {
  const match = expiresIn.match(/^(\d+)([smhd])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000;
  const val = parseInt(match[1], 10);
  const unit = match[2];
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return val * multipliers[unit];
}

export async function register(req, res) {
  try {
    const { name, email, password } = req.body;

    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const hashedPassword = await bcrypt.hash(password, config.bcryptCost);
    const user = await createUser({ name, email, password: hashedPassword });

    const token = generateAccessToken(user.id);
    const refreshToken = generateRefreshToken(user.id);
    const expiresAt = new Date(Date.now() + parseExpiry(config.refreshTokenExpiresIn));

    await saveRefreshToken({ token: refreshToken, userId: user.id, expiresAt });

    res.status(201).json({ token, refreshToken });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function login(req, res) {
  try {
    const { email, password } = req.body;

    const user = await findUserByEmail(email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = generateAccessToken(user.id);
    const refreshToken = generateRefreshToken(user.id);
    const expiresAt = new Date(Date.now() + parseExpiry(config.refreshTokenExpiresIn));

    await saveRefreshToken({ token: refreshToken, userId: user.id, expiresAt });

    res.json({ token, refreshToken });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function refreshToken(req, res) {
  try {
    const { refreshToken: token } = req.body;

    const storedToken = await findRefreshToken(token);
    if (!storedToken) {
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    if (new Date() > storedToken.expiresAt) {
      await deleteRefreshToken(token);
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    let payload;
    try {
      payload = jwt.verify(token, config.refreshTokenSecret);
    } catch {
      await deleteRefreshToken(token);
      return res.status(401).json({ error: 'Invalid or expired refresh token' });
    }

    const newAccessToken = generateAccessToken(payload.userId);

    res.json({ token: newAccessToken });
  } catch (error) {
    res.status(500).json({ error: 'Internal server error' });
  }
}
