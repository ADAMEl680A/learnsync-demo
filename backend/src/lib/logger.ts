import pino from 'pino';

const base = pino({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
});

type LogLevel = 'info' | 'error' | 'warn' | 'debug';

function write(level: LogLevel, args: unknown[]) {
  const [first, ...rest] = args;
  if (typeof first === 'string') {
    if (rest.length > 0) {
      base[level]({ details: rest }, first);
    } else {
      base[level](first);
    }
    return;
  }
  if (first instanceof Error) {
    base[level](first, rest.filter((v) => typeof v === 'string').join(' '));
    return;
  }
  base[level](first as object, ...(rest as [string]));
}

const logger = {
  info: (...args: unknown[]) => write('info', args),
  error: (...args: unknown[]) => write('error', args),
  warn: (...args: unknown[]) => write('warn', args),
  debug: (...args: unknown[]) => write('debug', args),
};

export default logger;
