const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Migraciones de Drizzle (.sql) empaquetadas con la app.
config.resolver.sourceExts.push('sql');

// El proxy del LLM (Cloudflare Worker) es un proyecto aparte con sus propias dependencias:
// solo se bloquea la carpeta `proxy/` de la raíz, no otras carpetas con ese nombre.
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
config.resolver.blockList = [new RegExp(`^${escape(path.join(__dirname, 'proxy'))}[\\\\/]`)];

module.exports = config;
