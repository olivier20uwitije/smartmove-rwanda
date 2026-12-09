const levels = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const configuredLevel = (process.env.LOG_LEVEL || '').toLowerCase();
const minimumLevel = levels[configuredLevel] ?? levels.info;

const write = (level, message, meta) => {
  if (levels[level] < minimumLevel) {
    return;
  }

  const timestamp = new Date().toISOString();
  const line = `[${timestamp}] [${level.toUpperCase()}] ${message}`;

  if (meta !== undefined) {
    console[level === 'debug' ? 'log' : level](line, meta);
    return;
  }

  console[level === 'debug' ? 'log' : level](line);
};

export const logger = {
  debug: (message, meta) => write('debug', message, meta),
  info: (message, meta) => write('info', message, meta),
  warn: (message, meta) => write('warn', message, meta),
  error: (message, meta) => write('error', message, meta),
};

export default logger;
