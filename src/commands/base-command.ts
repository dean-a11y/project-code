/**
 * Base command class for all CLI commands
 */

import { ICommand, CommandArgs, CommandOption, ExecutionResult } from '../types';
import { createCommandLogger } from '../utils';
import winston from 'winston';

/**
 * Abstract base class for all commands
 */
export abstract class BaseCommand implements ICommand {
  public abstract readonly name: string;
  public abstract readonly description: string;
  public readonly aliases?: string[];
  public readonly options?: CommandOption[];

  protected _logger?: winston.Logger;

  protected get logger(): winston.Logger {
    if (!this._logger) {
      this._logger = createCommandLogger(this.name);
    }
    return this._logger;
  }

  constructor() {
    // Logger will be created on first access
  }

  /**
   * Execute the command - must be implemented by subclasses
   */
  public abstract execute(args: CommandArgs): Promise<void>;

  /**
   * Validate command arguments - default implementation
   */
  public async validate(args: CommandArgs): Promise<boolean> {
    // Basic validation - check required options
    if (this.options) {
      for (const option of this.options) {
        if (option.required) {
          const optionKey = this.extractOptionKey(option.flags);
          if (!(optionKey in args.options)) {
            this.logger.error(`Required option missing: ${option.flags}`);
            return false;
          }
        }
      }
    }

    return true;
  }

  /**
   * Get command help text
   */
  public getHelp(): string {
    let help = `${this.name} - ${this.description}\n`;

    if (this.aliases && this.aliases.length > 0) {
      help += `Aliases: ${this.aliases.join(', ')}\n`;
    }

    if (this.options && this.options.length > 0) {
      help += '\nOptions:\n';
      for (const option of this.options) {
        help += `  ${option.flags.padEnd(20)} ${option.description}`;
        if (option.defaultValue !== undefined) {
          help += ` (default: ${option.defaultValue})`;
        }
        if (option.required) {
          help += ' [required]';
        }
        help += '\n';
      }
    }

    return help;
  }

  /**
   * Execute with error handling and logging
   */
  public async safeExecute(args: CommandArgs): Promise<ExecutionResult> {
    const startTime = Date.now();

    try {
      this.logger.info(`Starting command: ${this.name}`, { args });

      // Validate arguments
      const isValid = await this.validate(args);
      if (!isValid) {
        return {
          success: false,
          exitCode: 1,
          stderr: 'Command validation failed',
          duration: Date.now() - startTime,
          error: new Error('Validation failed'),
        };
      }

      // Execute command
      await this.execute(args);

      const duration = Date.now() - startTime;
      this.logger.info(`Command completed successfully`, { duration });

      return {
        success: true,
        exitCode: 0,
        duration,
      };

    } catch (error) {
      const duration = Date.now() - startTime;
      const commandError = error as Error;

      this.logger.error(`Command failed: ${commandError.message}`, {
        error: commandError.stack,
        duration,
        args
      });

      return {
        success: false,
        exitCode: 1,
        stderr: commandError.message,
        duration,
        error: commandError,
      };
    }
  }

  /**
   * Show help information
   */
  protected showHelp(): void {
    console.log(this.getHelp());
  }

  /**
   * Show error message
   */
  protected showError(message: string): void {
    console.error(`Error: ${message}`);
    this.logger.error(message);
  }

  /**
   * Show success message
   */
  protected showSuccess(message: string): void {
    console.log(`✓ ${message}`);
    this.logger.info(message);
  }

  /**
   * Show warning message
   */
  protected showWarning(message: string): void {
    console.warn(`⚠ ${message}`);
    this.logger.warn(message);
  }

  /**
   * Show info message
   */
  protected showInfo(message: string): void {
    console.log(`ℹ ${message}`);
    this.logger.info(message);
  }

  /**
   * Prompt user for confirmation
   */
  protected async promptConfirm(message: string): Promise<boolean> {
    const readline = require('readline');
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    return new Promise((resolve) => {
      rl.question(`${message} (y/N): `, (answer: string) => {
        rl.close();
        resolve(answer.toLowerCase().startsWith('y'));
      });
    });
  }

  /**
   * Execute shell command
   */
  protected async executeShell(command: string, cwd?: string): Promise<ExecutionResult> {
    const { spawn } = require('child_process');
    const startTime = Date.now();

    return new Promise((resolve) => {
      const child = spawn('sh', ['-c', command], {
        cwd: cwd || process.cwd(),
        stdio: 'pipe',
      });

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (data: Buffer) => {
        stdout += data.toString();
      });

      child.stderr.on('data', (data: Buffer) => {
        stderr += data.toString();
      });

      child.on('close', (exitCode: number) => {
        const duration = Date.now() - startTime;

        resolve({
          success: exitCode === 0,
          exitCode,
          stdout,
          stderr,
          duration,
        });
      });

      child.on('error', (error: Error) => {
        const duration = Date.now() - startTime;

        resolve({
          success: false,
          exitCode: 1,
          stderr: error.message,
          duration,
          error,
        });
      });
    });
  }

  /**
   * Check if running in project directory
   */
  protected async isInProjectDirectory(): Promise<boolean> {
    const fs = require('fs/promises');
    const path = require('path');

    try {
      // Check for common project indicators
      const indicators = [
        'package.json',
        '.git',
        'Cargo.toml',
        'requirements.txt',
        'go.mod',
        'pom.xml',
        'build.gradle',
        '.claude.json'
      ];

      for (const indicator of indicators) {
        const filePath = path.join(process.cwd(), indicator);
        try {
          await fs.access(filePath);
          return true;
        } catch {
          // Continue checking other indicators
        }
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * Get current project root
   */
  protected async getProjectRoot(): Promise<string | null> {
    const path = require('path');
    let currentDir = process.cwd();
    const root = path.parse(currentDir).root;

    while (currentDir !== root) {
      if (await this.isProjectRootDir(currentDir)) {
        return currentDir;
      }
      currentDir = path.dirname(currentDir);
    }

    return null;
  }

  /**
   * Check if directory is project root
   */
  private async isProjectRootDir(dir: string): Promise<boolean> {
    const fs = require('fs/promises');
    const path = require('path');

    try {
      const indicators = [
        '.git',
        'package.json',
        'Cargo.toml',
        'go.mod',
        'requirements.txt',
        'pom.xml',
        '.claude.json'
      ];

      for (const indicator of indicators) {
        try {
          await fs.access(path.join(dir, indicator));
          return true;
        } catch {
          // Continue checking
        }
      }

      return false;
    } catch {
      return false;
    }
  }

  /**
   * Extract option key from flags string
   */
  private extractOptionKey(flags: string): string {
    // Extract long option (--flag) or short option (-f)
    const match = flags.match(/--([a-zA-Z-]+)/) || flags.match(/-([a-zA-Z])/);
    return match ? match[1] : flags;
  }
}