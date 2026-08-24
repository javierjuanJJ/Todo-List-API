import corsMiddleware from 'cors';
import config from '../config.js';

export function cors() {
  return corsMiddleware(config.cors);
}
