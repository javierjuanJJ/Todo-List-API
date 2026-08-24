#!/usr/bin/env node
/**
 * Script para empaquetar todo el proyecto en un archivo .zip
 * Uso: node scripts/package.mjs
 */
import { execSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const OUTPUT = join(ROOT, 'todo-list-api.zip');

try {
  execSync(
    `cd "${ROOT}" && zip -r "${OUTPUT}" spec/ backend/ -x "backend/node_modules/*" "backend/.env" "backend/.git/*"`,
    { stdio: 'inherit' }
  );
  console.log(`\n✅ ZIP creado: ${OUTPUT}`);
} catch {
  console.log('zip no disponible, usando tar.gz como alternativa...');
  execSync(
    `cd "${ROOT}" && tar -czf todo-list-api.tar.gz --exclude=node_modules --exclude=.git --exclude=dist spec/ backend/`,
    { stdio: 'inherit' }
  );
  console.log('\n✅ TAR.GZ creado: todo-list-api.tar.gz');
}
