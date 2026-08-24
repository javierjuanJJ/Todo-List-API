import { getPrisma } from '../db.js';

export async function createUser({ name, email, password }) {
  const prisma = getPrisma();
  return prisma.user.create({
    data: { name, email, password },
    select: { id: true, name: true, email: true, createdAt: true },
  });
}

export async function findUserByEmail(email) {
  const prisma = getPrisma();
  return prisma.user.findUnique({ where: { email } });
}

export async function findUserById(id) {
  const prisma = getPrisma();
  return prisma.user.findUnique({ where: { id } });
}

export async function saveRefreshToken({ token, userId, expiresAt }) {
  const prisma = getPrisma();
  return prisma.refreshToken.create({
    data: { token, userId, expiresAt },
  });
}

export async function findRefreshToken(token) {
  const prisma = getPrisma();
  return prisma.refreshToken.findUnique({
    where: { token },
    include: { user: true },
  });
}

export async function deleteRefreshToken(token) {
  const prisma = getPrisma();
  return prisma.refreshToken.delete({ where: { token } });
}

export async function deleteRefreshTokensByUserId(userId) {
  const prisma = getPrisma();
  return prisma.refreshToken.deleteMany({ where: { userId } });
}
