import config from '../config.js';

const clients = new Map();

function getClient(ip) {
  if (!clients.has(ip)) {
    clients.set(ip, { count: 0, resetTime: Date.now() + config.rateLimit.windowMs });
  }
  return clients.get(ip);
}

export function rateLimiter(req, res, next) {
  const ip = req.ip || req.connection.remoteAddress;
  const client = getClient(ip);

  if (Date.now() > client.resetTime) {
    client.count = 0;
    client.resetTime = Date.now() + config.rateLimit.windowMs;
  }

  client.count++;

  const remaining = Math.max(0, config.rateLimit.max - client.count);
  const resetSeconds = Math.ceil((client.resetTime - Date.now()) / 1000);

  res.set('X-RateLimit-Limit', config.rateLimit.max);
  res.set('X-RateLimit-Remaining', remaining);
  res.set('X-RateLimit-Reset', resetSeconds);

  if (client.count > config.rateLimit.max) {
    return res.status(429).json({
      error: 'Too many requests, please try again later',
    });
  }

  next();
}
