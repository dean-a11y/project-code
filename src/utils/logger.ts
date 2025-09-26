/**
 * Winston-based logging utility with configuration support
 */

import winston from 'winston';
import * as path from 'path';
import * as os from 'os';
import { LogLevel, LoggingConfig } from '../types';

/**
 * Logger class with configurable winston instance
 */
export class Logger {
  private static _instance: Logger;
  private _logger: winston.Logger;
  private _config: LoggingConfig;

  private constructor(config?: LoggingConfig) {
    this._config = config || this.getDefaultConfig();
    this._logger = this.createLogger();
  }

  /**
   * Get singleton logger instance
   */
  public static getInstance(config?: LoggingConfig): Logger {
    if (!this._instance) {
      this._instance = new Logger(config);
    } else if (config) {
      this._instance.updateConfig(config);
    }
    return this._instance;
  }

  /**
   * Update logger configuration
   */
  public updateConfig(config: LoggingConfig): void {
    this._config = config;
    this._logger = this.createLogger();
  }

  /**
   * Log error message
   */
  public error(message: string, meta?: any): void {
    this._logger.error(message, meta);
  }

  /**
   * Log warning message
   */
  public warn(message: string, meta?: any): void {
    this._logger.warn(message, meta);
  }

  /**
   * Log info message
   */
  public info(message: string, meta?: any): void {
    this._logger.info(message, meta);
  }

  /**
   * Log debug message
   */
  public debug(message: string, meta?: any): void {
    this._logger.debug(message, meta);
  }

  /**
   * Log message at specified level
   */
  public log(level: LogLevel, message: string, meta?: any): void {
    this._logger.log(level, message, meta);
  }

  /**
   * Create child logger with additional context
   */
  public child(context: Record<string, any>): winston.Logger {
    return this._logger.child(context);
  }

  /**
   * Get raw winston logger instance
   */
  public getWinstonLogger(): winston.Logger {
    return this._logger;
  }

  /**
   * Create winston logger with current configuration
   */
  private createLogger(): winston.Logger {
    const transports: winston.transport[] = [];

    // Console transport
    if (this._config.console) {
      transports.push(
        new winston.transports.Console({
          level: this._config.level,
          format: winston.format.combine(
            winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
            winston.format.errors({ stack: true }),
            winston.format.colorize(),
            winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
              let log = `${timestamp} [${level}]: ${message}`;

              if (stack) {
                log += `\n${stack}`;
              }

              if (Object.keys(meta).length > 0) {
                log += `\n${JSON.stringify(meta, null, 2)}`;
              }

              return log;
            })
          ),
        })
      );
    }

    // File transport
    if (this._config.file && this._config.filePath) {
      transports.push(
        new winston.transports.File({
          filename: this._config.filePath,
          level: this._config.level,
          format: winston.format.combine(
            winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
            winston.format.errors({ stack: true }),
            winston.format.json()
          ),
          maxsize: 10 * 1024 * 1024, // 10MB
          maxFiles: 5,
        })
      );
    }

    return winston.createLogger({
      level: this._config.level,
      transports,
      exitOnError: false,
      handleExceptions: true,
      handleRejections: true,
    });
  }

  /**
   * Get default logging configuration
   */
  private getDefaultConfig(): LoggingConfig {
    return {
      level: 'info',
      console: true,
      file: false,
      filePath: path.join(os.homedir(), '.claude', 'logs', 'project-code.log'),
    };
  }
}

/**
 * Convenience functions for global logger access
 */
export const logger = Logger.getInstance();

export const log = {
  error: (message: string, meta?: any) => logger.error(message, meta),
  warn: (message: string, meta?: any) => logger.warn(message, meta),
  info: (message: string, meta?: any) => logger.info(message, meta),
  debug: (message: string, meta?: any) => logger.debug(message, meta),
};

/**
 * Create command-specific logger
 */
export function createCommandLogger(commandName: string): winston.Logger {
  return logger.child({ command: commandName });
}

/**
 * Create file operation logger
 */
export function createFileLogger(operation: string, filePath: string): winston.Logger {
  return logger.child({
    operation,
    file: filePath,
    category: 'file'
  });
}

/**
 * Create context logger
 */
export function createContextLogger(contextId: string): winston.Logger {
  return logger.child({
    contextId,
    category: 'context'
  });
}

/**
 * Performance timing logger
 */
export class PerformanceLogger {
  private startTime: number;
  private logger: winston.Logger;

  constructor(operation: string, context?: Record<string, any>) {
    this.startTime = Date.now();
    this.logger = logger.child({
      operation,
      category: 'performance',
      ...context
    });
  }

  /**
   * Log performance milestone
   */
  public milestone(name: string, meta?: any): void {
    const elapsed = Date.now() - this.startTime;
    this.logger.info(`Milestone: ${name}`, {
      elapsed_ms: elapsed,
      ...meta
    });
  }

  /**
   * Complete performance logging
   */
  public complete(meta?: any): void {
    const elapsed = Date.now() - this.startTime;
    this.logger.info('Operation completed', {
      total_time_ms: elapsed,
      ...meta
    });
  }

  /**
   * Log performance error
   */
  public error(error: Error, meta?: any): void {
    const elapsed = Date.now() - this.startTime;
    this.logger.error('Operation failed', {
      error: error.message,
      stack: error.stack,
      elapsed_ms: elapsed,
      ...meta
    });
  }
}

/**
 * Request/Response logger for CLI commands
 */
export class RequestLogger {
  private logger: winston.Logger;

  constructor(command: string, args: string[]) {
    this.logger = logger.child({
      command,
      args,
      category: 'request',
      requestId: this.generateRequestId()
    });
  }

  /**
   * Log request start
   */
  public start(): void {
    this.logger.info('Command started');
  }

  /**
   * Log request success
   */
  public success(result?: any): void {
    this.logger.info('Command completed successfully', { result });
  }

  /**
   * Log request error
   */
  public error(error: Error): void {
    this.logger.error('Command failed', {
      error: error.message,
      stack: error.stack
    });
  }

  /**
   * Log request warning
   */
  public warn(message: string, meta?: any): void {
    this.logger.warn(message, meta);
  }

  /**
   * Log request info
   */
  public info(message: string, meta?: any): void {
    this.logger.info(message, meta);
  }

  /**
   * Generate unique request ID
   */
  private generateRequestId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }
}