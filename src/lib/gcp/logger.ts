type Severity = 'DEBUG' | 'INFO' | 'WARNING' | 'ERROR';

function write(severity: Severity, message: string, meta?: Record<string, unknown>) {
  const entry = JSON.stringify({
    severity,
    message,
    timestamp: new Date().toISOString(),
    ...meta,
  });
  if (severity === 'ERROR') {
    console.error(entry);
  } else {
    console.log(entry);
  }
}

export const logger = {
  debug: (message: string, meta?: Record<string, unknown>) => write('DEBUG', message, meta),
  info: (message: string, meta?: Record<string, unknown>) => write('INFO', message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => write('WARNING', message, meta),
  error: (message: string, meta?: Record<string, unknown>) => write('ERROR', message, meta),
};
