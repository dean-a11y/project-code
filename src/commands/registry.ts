/**
 * Command registry for managing and discovering commands
 */

import { ICommand, CustomCommand, CommandArgs } from '../types';
import { logger } from '../utils';
import { BaseCommand } from './base-command';

/**
 * Command registry class
 */
export class CommandRegistry {
  private static _instance: CommandRegistry;
  private _commands: Map<string, ICommand> = new Map();
  private _aliases: Map<string, string> = new Map();
  private _customCommands: Map<string, CustomCommand> = new Map();

  /**
   * Get singleton instance
   */
  public static getInstance(): CommandRegistry {
    if (!this._instance) {
      this._instance = new CommandRegistry();
    }
    return this._instance;
  }

  /**
   * Register a command
   */
  public register(command: ICommand): void {
    this._commands.set(command.name, command);

    // Register aliases
    if (command.aliases) {
      for (const alias of command.aliases) {
        this._aliases.set(alias, command.name);
        logger.debug(`Registered alias: ${alias} -> ${command.name}`);
      }
    }

    logger.debug(`Registered command: ${command.name}`);
  }

  /**
   * Register multiple commands
   */
  public registerCommands(commands: ICommand[]): void {
    for (const command of commands) {
      this.register(command);
    }
  }

  /**
   * Register a custom command
   */
  public registerCustomCommand(name: string, customCommand: CustomCommand): void {
    this._customCommands.set(name, customCommand);
    logger.debug(`Registered custom command: ${name}`);
  }

  /**
   * Register multiple custom commands
   */
  public registerCustomCommands(commands: Record<string, CustomCommand>): void {
    for (const [name, command] of Object.entries(commands)) {
      this.registerCustomCommand(name, command);
    }
  }

  /**
   * Get command by name or alias
   */
  public get(name: string): ICommand | null {
    // Check direct command name
    if (this._commands.has(name)) {
      return this._commands.get(name)!;
    }

    // Check aliases
    if (this._aliases.has(name)) {
      const commandName = this._aliases.get(name)!;
      return this._commands.get(commandName) || null;
    }

    // Check custom commands
    if (this._customCommands.has(name)) {
      const customCommand = this._customCommands.get(name)!;
      return this.createCustomCommandWrapper(name, customCommand);
    }

    return null;
  }

  /**
   * Check if command exists
   */
  public has(name: string): boolean {
    return this.get(name) !== null;
  }

  /**
   * Get all registered commands
   */
  public getAll(): ICommand[] {
    return Array.from(this._commands.values());
  }

  /**
   * Get all command names (including aliases)
   */
  public getAllNames(): string[] {
    const names = new Set<string>();

    // Add command names
    for (const command of this._commands.values()) {
      names.add(command.name);
      if (command.aliases) {
        for (const alias of command.aliases) {
          names.add(alias);
        }
      }
    }

    // Add custom command names
    for (const name of this._customCommands.keys()) {
      names.add(name);
    }

    return Array.from(names).sort();
  }

  /**
   * Get commands by category (built-in vs custom)
   */
  public getCommandsByCategory(): { builtin: ICommand[], custom: string[] } {
    return {
      builtin: Array.from(this._commands.values()),
      custom: Array.from(this._customCommands.keys()),
    };
  }

  /**
   * Unregister a command
   */
  public unregister(name: string): boolean {
    const command = this._commands.get(name);
    if (!command) {
      return false;
    }

    // Remove aliases
    if (command.aliases) {
      for (const alias of command.aliases) {
        this._aliases.delete(alias);
      }
    }

    this._commands.delete(name);
    logger.debug(`Unregistered command: ${name}`);
    return true;
  }

  /**
   * Unregister custom command
   */
  public unregisterCustomCommand(name: string): boolean {
    if (this._customCommands.has(name)) {
      this._customCommands.delete(name);
      logger.debug(`Unregistered custom command: ${name}`);
      return true;
    }
    return false;
  }

  /**
   * Clear all commands
   */
  public clear(): void {
    this._commands.clear();
    this._aliases.clear();
    this._customCommands.clear();
    logger.debug('Cleared all commands');
  }

  /**
   * Get command suggestions for unknown command
   */
  public getSuggestions(input: string): string[] {
    const allNames = this.getAllNames();
    const suggestions: Array<{ name: string, score: number }> = [];

    for (const name of allNames) {
      const score = this.calculateSimilarity(input, name);
      if (score > 0.3) { // Threshold for suggestions
        suggestions.push({ name, score });
      }
    }

    return suggestions
      .sort((a, b) => b.score - a.score)
      .slice(0, 5)
      .map(s => s.name);
  }

  /**
   * Auto-discover and register commands from directory
   */
  public async autoDiscover(commandsDir: string): Promise<void> {
    const fs = require('fs/promises');
    const path = require('path');

    try {
      const files = await fs.readdir(commandsDir);

      for (const file of files) {
        if (file.endsWith('.js') || file.endsWith('.ts')) {
          const commandPath = path.join(commandsDir, file);

          try {
            const module = await import(commandPath);

            // Look for default export or named exports that extend BaseCommand
            if (module.default && typeof module.default === 'function') {
              const CommandClass = module.default;
              if (this.isCommandClass(CommandClass)) {
                const command = new CommandClass();
                this.register(command);
              }
            }

            // Check named exports
            for (const [exportName, exportValue] of Object.entries(module)) {
              if (exportName !== 'default' && typeof exportValue === 'function') {
                const CommandClass = exportValue as any;
                if (this.isCommandClass(CommandClass)) {
                  const command = new CommandClass();
                  this.register(command);
                }
              }
            }

          } catch (error) {
            logger.warn(`Failed to load command from ${file}:`, error);
          }
        }
      }

    } catch (error) {
      logger.error('Failed to auto-discover commands:', error);
    }
  }

  /**
   * Create wrapper for custom command
   */
  private createCustomCommandWrapper(name: string, customCommand: CustomCommand): ICommand {
    return new (class extends BaseCommand {
      public readonly name = name;
      public readonly description = customCommand.description;

      public async execute(_args: CommandArgs): Promise<void> {
        // Handle confirmation if required
        if (customCommand.confirm) {
          const confirmed = await this.promptConfirm(`Execute custom command "${name}"?`);
          if (!confirmed) {
            this.showInfo('Command cancelled');
            return;
          }
        }

        // Execute the custom command
        const result = await this.executeShell(customCommand.command, customCommand.cwd);

        if (!result.success) {
          throw new Error(`Custom command failed: ${result.stderr || 'Unknown error'}`);
        }

        if (result.stdout) {
          console.log(result.stdout);
        }
      }
    })();
  }

  /**
   * Check if a class is a valid command class
   */
  private isCommandClass(CommandClass: any): boolean {
    try {
      const instance = new CommandClass();
      return (
        typeof instance.name === 'string' &&
        typeof instance.description === 'string' &&
        typeof instance.execute === 'function'
      );
    } catch {
      return false;
    }
  }

  /**
   * Calculate string similarity using Levenshtein distance
   */
  private calculateSimilarity(a: string, b: string): number {
    const matrix = [];
    const aLen = a.length;
    const bLen = b.length;

    if (aLen === 0) return bLen === 0 ? 1 : 0;
    if (bLen === 0) return 0;

    // Create matrix
    for (let i = 0; i <= bLen; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= aLen; j++) {
      matrix[0][j] = j;
    }

    // Fill matrix
    for (let i = 1; i <= bLen; i++) {
      for (let j = 1; j <= aLen; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }

    const distance = matrix[bLen][aLen];
    const maxLen = Math.max(aLen, bLen);
    return (maxLen - distance) / maxLen;
  }
}

/**
 * Global command registry instance
 */
export const commandRegistry = CommandRegistry.getInstance();